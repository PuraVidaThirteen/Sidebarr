import { EMPTY_REACTIONS, isReactionKey, reactionTotal, type ReactionKey } from '@/data/reactions';
import type { AppNotification, FeedAuthor, FeedComment, FeedPost } from '@/data/types';
import { supabase } from '@/services/supabase/client';

async function uid(): Promise<string | null> {
  if (!supabase) return null;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session?.user.id) return session.user.id;
  // getSession() can be empty while a live user is still in React state;
  // getUser() rehydrates from storage so posting/reading hit the same backend.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

const createdListeners = new Set<(post: FeedPost) => void>();

/** Subscribe to newly created posts so the feed can prepend without a refetch. */
export function onPostCreated(listener: (post: FeedPost) => void): () => void {
  createdListeners.add(listener);
  return () => createdListeners.delete(listener);
}

function emitPostCreated(post: FeedPost) {
  remember(post);
  createdListeners.forEach((fn) => fn(post));
}

function postError(error: { message?: string; code?: string; details?: string }): string {
  const msg = `${error.message ?? ''} ${error.details ?? ''}`;
  if (error.code === '23503' || /foreign key|profiles/i.test(msg)) {
    return 'Could not post — your profile is still syncing. Wait a moment and try again.';
  }
  if (error.code === '42501' || /row-level security|permission denied/i.test(msg)) {
    return 'Could not post — the feed is not accepting posts yet. Run db/feed.sql in Supabase.';
  }
  if (/does not exist|schema cache|feed_posts/i.test(msg)) {
    return 'Could not post — feed tables are missing. Run db/feed.sql in the Supabase SQL editor.';
  }
  return error.message || 'Could not publish that post. Try again.';
}

/** Make sure a profiles row exists for this auth user so posting doesn't hit the FK. */
async function ensureOwnProfile(me: string, author?: FeedAuthor): Promise<void> {
  if (!supabase) return;
  const { data } = await supabase.from('profiles').select('id').eq('id', me).maybeSingle();
  if (data) return;

  const { data: auth } = await supabase.auth.getUser();
  const meta = (auth.user?.user_metadata ?? {}) as Record<string, string | undefined>;
  const name =
    author?.name?.trim() ||
    meta.full_name?.trim() ||
    meta.name?.trim() ||
    auth.user?.email?.split('@')[0] ||
    'New member';

  const { error } = await supabase.from('profiles').insert({
    id: me,
    name,
    avatar_url: author?.avatar ?? meta.avatar_url ?? meta.picture ?? null,
  });
  if (error && error.code !== '23505') {
    // Duplicate is fine (race with the signup trigger). Anything else surfaces on insert.
  }
}

// ---- Mock store (works with no backend so the Feed is demoable) ------------
type MockPost = { post: FeedPost; comments: FeedComment[] };
const mock = new Map<string, MockPost>();
const mockNotifs: AppNotification[] = [];
let mockSeq = 0;

function seedMock() {
  // A configured app never shows demo posts, whatever the session state.
  if (supabase || mock.size) return;
  const now = Date.now();
  const seed = (id: string, title: string, body: string, name: string, mins: number, likes: number, fire = 0) => {
    const reactions = { ...EMPTY_REACTIONS, like: likes, fire };
    mock.set(id, {
      post: {
        id,
        title,
        body,
        author: { id: `seed-${name}`, name },
        createdAt: new Date(now - mins * 60000).toISOString(),
        upvotes: reactionTotal(reactions),
        comments: 0,
        voted: false,
        reactions,
        myReactions: [],
        mine: false,
      },
      comments: [],
    });
  };
  seed('f1', 'Best way to warm-intro two founders?', 'Trying to connect a friend raising a seed round with an angel I know. Do you just cc both, or ask each first?', 'Maya Chen', 42, 12, 3);
  seed('f2', 'Anyone going to the AI Product Builders demo night?', 'Looks like a great lineup. Would love to meet a few of you there — reply if you’re going.', 'Daniel Okafor', 130, 7, 5);
  seed('f3', 'Underrated networking tip', 'Follow up within 24h with one specific thing you’ll do. Beats “great to meet you” every time.', 'Priya Nair', 300, 21, 8);
}

function blankPost(partial: Omit<FeedPost, 'upvotes' | 'voted' | 'reactions' | 'myReactions' | 'comments'> & Partial<Pick<FeedPost, 'comments' | 'reactions' | 'myReactions'>>): FeedPost {
  const reactions = partial.reactions ?? { ...EMPTY_REACTIONS };
  const myReactions = partial.myReactions ?? [];
  return {
    ...partial,
    comments: partial.comments ?? 0,
    reactions,
    myReactions,
    upvotes: reactionTotal(reactions),
    voted: myReactions.includes('like'),
  };
}

/** Optimistic toggle used by the feed + post screens. */
export function applyReactionToggle(post: FeedPost, key: ReactionKey): FeedPost {
  const on = post.myReactions.includes(key);
  const reactions = { ...post.reactions, [key]: Math.max(0, (post.reactions[key] ?? 0) + (on ? -1 : 1)) };
  const myReactions = on ? post.myReactions.filter((k) => k !== key) : [...post.myReactions, key];
  return blankPost({ ...post, reactions, myReactions });
}

// ---------------------------------------------------------------------------

const POST_SELECT = 'id,title,body,created_at,author_id, author:profiles(id,name,avatar_url)';
const POST_SELECT_PLAIN = 'id,title,body,created_at,author_id';

type Cached = { post: FeedPost; comments: FeedComment[] };
const memory = new Map<string, Cached>();

function remember(post: FeedPost, comments: FeedComment[] = []) {
  const prev = memory.get(post.id);
  memory.set(post.id, { post, comments: comments.length ? comments : (prev?.comments ?? []) });
}

/** Snapshot a post so the detail screen can render even if the live fetch misses. */
export function cachePost(post: FeedPost) {
  remember(post);
}

function paramId(id: string | string[] | undefined): string {
  const raw = Array.isArray(id) ? id[0] : id;
  return (raw ?? '').trim();
}

type PostRow = {
  id: string;
  title: string;
  body: string;
  created_at: string;
  author_id: string;
  author: { id: string; name: string | null; avatar_url: string | null } | null;
};

function rowToPost(
  r: PostRow,
  me: string,
  extras: { comments: number; reactions: Record<ReactionKey, number>; myReactions: ReactionKey[] },
): FeedPost {
  return blankPost({
    id: r.id,
    title: r.title,
    body: r.body,
    author: { id: r.author_id, name: r.author?.name ?? 'Member', avatar: r.author?.avatar_url ?? null },
    createdAt: r.created_at,
    comments: extras.comments,
    reactions: extras.reactions,
    myReactions: extras.myReactions,
    mine: r.author_id === me,
  });
}

type ReactionAgg = { counts: Map<string, Record<ReactionKey, number>>; mine: Map<string, ReactionKey[]> };

function emptyAgg(): ReactionAgg {
  return { counts: new Map(), mine: new Map() };
}

function bump(agg: ReactionAgg, postId: string, emoji: string, mine: boolean) {
  if (!isReactionKey(emoji)) return;
  const counts = agg.counts.get(postId) ?? { ...EMPTY_REACTIONS };
  counts[emoji] += 1;
  agg.counts.set(postId, counts);
  if (mine) {
    const list = agg.mine.get(postId) ?? [];
    list.push(emoji);
    agg.mine.set(postId, list);
  }
}

/** Load reactions; fall back to the original upvote table if the new one isn't applied yet. */
async function loadReactions(postIds: string[], me: string): Promise<ReactionAgg> {
  if (!supabase || postIds.length === 0) return emptyAgg();

  const { data: reactions, error } = await supabase
    .from('feed_reactions')
    .select('post_id,profile_id,emoji')
    .in('post_id', postIds);

  const agg = emptyAgg();

  if (!error) {
    (reactions ?? []).forEach((row) => {
      const r = row as { post_id: string; profile_id: string; emoji: string };
      bump(agg, r.post_id, r.emoji, r.profile_id === me);
    });
    return agg;
  }

  const { data: votes } = await supabase.from('feed_votes').select('post_id,profile_id').in('post_id', postIds);
  (votes ?? []).forEach((row) => {
    const v = row as { post_id: string; profile_id: string };
    bump(agg, v.post_id, 'like', v.profile_id === me);
  });
  return agg;
}

/** The feed, newest first. Optional case-insensitive search over title + body. */
export async function getFeed(search?: string): Promise<FeedPost[]> {
  const me = await uid();
  if (supabase && !me) throw new Error('Sign in again to see the feed.');
  if (!supabase || !me) {
    seedMock();
    const q = (search ?? '').trim().toLowerCase();
    return [...mock.values()]
      .map((m) => m.post)
      .filter((p) => !q || p.title.toLowerCase().includes(q) || p.body.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((p) => {
        remember(p, mock.get(p.id)?.comments ?? []);
        return p;
      });
  }

  let query = supabase.from('feed_posts').select(POST_SELECT).order('created_at', { ascending: false });
  const q = (search ?? '').trim();
  if (q) query = query.or(`title.ilike.%${q}%,body.ilike.%${q}%`);
  let { data, error } = await query;
  // Nested author embed can 400 if the FK isn't in PostgREST's schema cache;
  // retry without it so a freshly-written post still appears on Latest.
  // A network failure has no PostgREST code: a second query would only fail too.
  if (error && !error.code) throw error;
  if (error) {
    let fallback = supabase.from('feed_posts').select('id,title,body,created_at,author_id').order('created_at', { ascending: false });
    if (q) fallback = fallback.or(`title.ilike.%${q}%,body.ilike.%${q}%`);
    const retry = await fallback;
    if (retry.error) throw error;
    data = retry.data as typeof data;
    error = null;
  }
  const posts = (data as unknown as PostRow[]) ?? [];
  const ids = posts.map((p) => p.id);
  if (ids.length === 0) return [];

  const [{ data: comments }, reactions] = await Promise.all([
    supabase.from('feed_comments').select('post_id').in('post_id', ids),
    loadReactions(ids, me),
  ]);
  const commentCount = new Map<string, number>();
  (comments ?? []).forEach((c) => commentCount.set((c as { post_id: string }).post_id, (commentCount.get((c as { post_id: string }).post_id) ?? 0) + 1));

  const mapped = posts.map((p) =>
    rowToPost(p, me, {
      comments: commentCount.get(p.id) ?? 0,
      reactions: reactions.counts.get(p.id) ?? { ...EMPTY_REACTIONS },
      myReactions: reactions.mine.get(p.id) ?? [],
    }),
  );
  mapped.forEach((p) => remember(p));
  return mapped;
}

/** A post with its comments (oldest → newest). */
export async function getPost(id: string | string[] | undefined): Promise<{ post: FeedPost; comments: FeedComment[] } | null> {
  const postId = paramId(id);
  if (!postId) return null;

  const fromMemory = async (): Promise<Cached | null> => {
    const hit = memory.get(postId);
    if (hit) return hit;
    seedMock();
    const m = mock.get(postId);
    return m ? { post: m.post, comments: m.comments } : null;
  };

  const me = await uid();
  if (!supabase || !me) return fromMemory();

  try {
    const withAuthor = await supabase.from('feed_posts').select(POST_SELECT).eq('id', postId).maybeSingle();
    let row = withAuthor.data as unknown as PostRow | null;
    let fetchError = withAuthor.error;

    // Same fallback as the feed list: embed/FK cache issues, or a non-uuid demo
    // id, should not blank the detail screen.
    if (fetchError || !row) {
      const plain = await supabase.from('feed_posts').select(POST_SELECT_PLAIN).eq('id', postId).maybeSingle();
      if (!plain.error && plain.data) {
        row = plain.data as unknown as PostRow;
        fetchError = null;
      }
    }

    if (fetchError || !row) return fromMemory();

    let comments: FeedComment[] = [];
    let extras = { comments: 0, reactions: { ...EMPTY_REACTIONS }, myReactions: [] as ReactionKey[] };
    try {
      const [{ count: cCount }, reactions, { data: commentRows }] = await Promise.all([
        supabase.from('feed_comments').select('id', { count: 'exact', head: true }).eq('post_id', postId),
        loadReactions([postId], me),
        supabase
          .from('feed_comments')
          .select('id,post_id,body,created_at,author_id, author:profiles(id,name,avatar_url)')
          .eq('post_id', postId)
          .order('created_at', { ascending: true }),
      ]);
      extras = {
        comments: cCount ?? 0,
        reactions: reactions.counts.get(postId) ?? { ...EMPTY_REACTIONS },
        myReactions: reactions.mine.get(postId) ?? [],
      };
      comments = ((commentRows as unknown as PostRow[]) ?? []).map((c) => ({
        id: c.id,
        postId,
        body: c.body,
        author: { id: c.author_id, name: c.author?.name ?? 'Member', avatar: c.author?.avatar_url ?? null },
        createdAt: c.created_at,
        mine: c.author_id === me,
      }));
    } catch {
      const cached = memory.get(postId);
      if (cached) comments = cached.comments;
    }

    const post = rowToPost(row, me, extras);
    remember(post, comments);
    return { post, comments };
  } catch {
    return fromMemory();
  }
}

/** Create a post. Returns it so the compose screen can navigate away. */
export async function createPost(title: string, body: string, author?: FeedAuthor): Promise<FeedPost> {
  const t = title.trim();
  const b = body.trim();
  if (!t) throw new Error('Give the post a title.');

  const me = (await uid()) ?? author?.id ?? null;

  // Only the in-memory demo store when there is no backend. If Supabase is
  // configured, never "succeed" against mock — that's how posts vanished from
  // Latest (compose wrote locally, the feed then read the live table).
  if (!supabase) {
    if (!me) throw new Error('You need to be signed in to post.');
    seedMock();
    const id = `f-mock-${(mockSeq += 1)}`;
    const post = blankPost({
      id,
      title: t,
      body: b,
      author: author ?? { id: me, name: 'You' },
      createdAt: new Date().toISOString(),
      mine: true,
    });
    mock.set(id, { post, comments: [] });
    emitPostCreated(post);
    return post;
  }

  if (!me) throw new Error('You need to be signed in to post.');

  await ensureOwnProfile(me, author);

  // Don't embed `author:profiles` on the returning select — a missing
  // relationship in the schema cache used to fail the whole insert round-trip
  // after the row was already written (compose looked like a no-op).
  const { data, error } = await supabase
    .from('feed_posts')
    .insert({ author_id: me, title: t, body: b })
    .select('id,title,body,created_at,author_id')
    .single();
  if (error) throw new Error(postError(error));

  const row = data as { id: string; title: string; body: string; created_at: string; author_id: string };
  const post = blankPost({
    id: row.id,
    title: row.title,
    body: row.body,
    author: author ?? { id: me, name: 'You' },
    createdAt: row.created_at,
    mine: true,
  });
  emitPostCreated(post);
  return post;
}

/** Add a comment; the DB trigger notifies the post author. */
export async function addComment(postId: string, body: string): Promise<FeedComment | null> {
  const me = await uid();
  const b = body.trim();
  if (!b) return null;

  if (supabase && !me) throw new Error('You need to be signed in to comment.');
  if (!supabase || !me) {
    seedMock();
    const m = mock.get(postId);
    if (!m) return null;
    const comment: FeedComment = {
      id: `${postId}-c${m.comments.length}`,
      postId,
      body: b,
      author: { id: 'me', name: 'You' },
      createdAt: new Date().toISOString(),
      mine: true,
    };
    m.comments.push(comment);
    m.post.comments += 1;
    return comment;
  }

  const { data, error } = await supabase
    .from('feed_comments')
    .insert({ post_id: postId, author_id: me, body: b })
    .select('id,post_id,body,created_at,author_id, author:profiles(id,name,avatar_url)')
    .single();
  if (error) throw error;
  const c = data as unknown as PostRow;
  return {
    id: c.id,
    postId,
    body: c.body,
    author: { id: c.author_id, name: c.author?.name ?? 'You', avatar: c.author?.avatar_url ?? null },
    createdAt: c.created_at,
    mine: true,
  };
}

/** Toggle one reaction emoji. Returns whether it is now on. */
export async function toggleReaction(postId: string, key: ReactionKey, currentlyOn: boolean): Promise<boolean> {
  const me = await uid();
  if (supabase && !me) throw new Error('You need to be signed in to react.');
  if (!supabase || !me) {
    seedMock();
    const m = mock.get(postId);
    if (m) m.post = applyReactionToggle(m.post, key);
    return !currentlyOn;
  }

  if (currentlyOn) {
    const { error } = await supabase.from('feed_reactions').delete().eq('post_id', postId).eq('profile_id', me).eq('emoji', key);
    if (error) {
      if (key === 'like') await supabase.from('feed_votes').delete().eq('post_id', postId).eq('profile_id', me);
      else throw error;
    }
    return false;
  }

  const { error } = await supabase.from('feed_reactions').insert({ post_id: postId, profile_id: me, emoji: key });
  if (error) {
    if (key === 'like') {
      await supabase.from('feed_votes').insert({ post_id: postId, profile_id: me });
      return true;
    }
    throw error;
  }
  return true;
}

/** @deprecated Use toggleReaction('like'). */
export async function toggleVote(postId: string, currentlyVoted: boolean): Promise<boolean> {
  return toggleReaction(postId, 'like', currentlyVoted);
}

// ---- Notifications --------------------------------------------------------

type NotifRow = {
  id: string;
  type: 'feed_comment';
  post_id: string | null;
  preview: string | null;
  read: boolean;
  created_at: string;
  actor: { id: string; name: string | null; avatar_url: string | null } | null;
};

export async function getNotifications(): Promise<AppNotification[]> {
  const me = await uid();
  if (!supabase || !me) return mockNotifs;

  const { data, error } = await supabase
    .from('notifications')
    .select('id,type,post_id,preview,read,created_at, actor:profiles(id,name,avatar_url)')
    .eq('recipient_id', me)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data as unknown as NotifRow[]) ?? []).map((n) => ({
    id: n.id,
    type: n.type,
    actor: { id: n.actor?.id ?? '', name: n.actor?.name ?? 'Someone', avatar: n.actor?.avatar_url ?? null },
    postId: n.post_id,
    preview: n.preview ?? '',
    read: n.read,
    createdAt: n.created_at,
  }));
}

export async function unreadNotificationCount(): Promise<number> {
  const me = await uid();
  if (!supabase || !me) return mockNotifs.filter((n) => !n.read).length;
  const { count } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('recipient_id', me)
    .eq('read', false);
  return count ?? 0;
}

export async function markNotificationsRead(): Promise<void> {
  const me = await uid();
  if (!supabase || !me) {
    mockNotifs.forEach((n) => (n.read = true));
    return;
  }
  await supabase.from('notifications').update({ read: true }).eq('recipient_id', me).eq('read', false);
}
