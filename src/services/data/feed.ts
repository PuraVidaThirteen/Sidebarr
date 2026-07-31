import type { AppNotification, FeedComment, FeedPost } from '@/data/types';
import { supabase } from '@/services/supabase/client';

async function uid(): Promise<string | null> {
  if (!supabase) return null;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user.id ?? null;
}

// ---- Mock store (works with no backend so the Feed is demoable) ------------
type MockPost = { post: FeedPost; comments: FeedComment[] };
const mock = new Map<string, MockPost>();
const mockNotifs: AppNotification[] = [];
let mockSeq = 0;

function seedMock() {
  if (mock.size) return;
  const now = Date.now();
  const seed = (id: string, title: string, body: string, name: string, mins: number, ups: number) => {
    mock.set(id, {
      post: {
        id,
        title,
        body,
        author: { id: `seed-${name}`, name },
        createdAt: new Date(now - mins * 60000).toISOString(),
        upvotes: ups,
        comments: 0,
        voted: false,
        mine: false,
      },
      comments: [],
    });
  };
  seed('f1', 'Best way to warm-intro two founders?', 'Trying to connect a friend raising a seed round with an angel I know. Do you just cc both, or ask each first?', 'Maya Chen', 42, 12);
  seed('f2', 'Anyone going to the AI Product Builders demo night?', 'Looks like a great lineup. Would love to meet a few of you there — reply if you’re going.', 'Daniel Okafor', 130, 7);
  seed('f3', 'Underrated networking tip', 'Follow up within 24h with one specific thing you’ll do. Beats “great to meet you” every time.', 'Priya Nair', 300, 21);
}

// ---------------------------------------------------------------------------

const POST_SELECT = 'id,title,body,created_at,author_id, author:profiles(id,name,avatar_url)';

type PostRow = {
  id: string;
  title: string;
  body: string;
  created_at: string;
  author_id: string;
  author: { id: string; name: string | null; avatar_url: string | null } | null;
};

function rowToPost(r: PostRow, me: string, counts: { up: number; comments: number }, voted: boolean): FeedPost {
  return {
    id: r.id,
    title: r.title,
    body: r.body,
    author: { id: r.author_id, name: r.author?.name ?? 'Member', avatar: r.author?.avatar_url ?? null },
    createdAt: r.created_at,
    upvotes: counts.up,
    comments: counts.comments,
    voted,
    mine: r.author_id === me,
  };
}

/** The feed, newest first. Optional case-insensitive search over title + body. */
export async function getFeed(search?: string): Promise<FeedPost[]> {
  const me = await uid();
  if (!supabase || !me) {
    seedMock();
    const q = (search ?? '').trim().toLowerCase();
    return [...mock.values()]
      .map((m) => m.post)
      .filter((p) => !q || p.title.toLowerCase().includes(q) || p.body.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  let query = supabase.from('feed_posts').select(POST_SELECT).order('created_at', { ascending: false });
  const q = (search ?? '').trim();
  if (q) query = query.or(`title.ilike.%${q}%,body.ilike.%${q}%`);
  const { data, error } = await query;
  if (error) throw error;
  const posts = (data as unknown as PostRow[]) ?? [];
  const ids = posts.map((p) => p.id);
  if (ids.length === 0) return [];

  const [{ data: comments }, { data: votes }] = await Promise.all([
    supabase.from('feed_comments').select('post_id').in('post_id', ids),
    supabase.from('feed_votes').select('post_id,profile_id').in('post_id', ids),
  ]);
  const commentCount = new Map<string, number>();
  (comments ?? []).forEach((c) => commentCount.set((c as { post_id: string }).post_id, (commentCount.get((c as { post_id: string }).post_id) ?? 0) + 1));
  const upCount = new Map<string, number>();
  const myVotes = new Set<string>();
  (votes ?? []).forEach((v) => {
    const row = v as { post_id: string; profile_id: string };
    upCount.set(row.post_id, (upCount.get(row.post_id) ?? 0) + 1);
    if (row.profile_id === me) myVotes.add(row.post_id);
  });

  return posts.map((p) =>
    rowToPost(p, me, { up: upCount.get(p.id) ?? 0, comments: commentCount.get(p.id) ?? 0 }, myVotes.has(p.id)),
  );
}

/** A post with its comments (oldest → newest). */
export async function getPost(id: string): Promise<{ post: FeedPost; comments: FeedComment[] } | null> {
  const me = await uid();
  if (!supabase || !me) {
    seedMock();
    const m = mock.get(id);
    return m ? { post: m.post, comments: m.comments } : null;
  }

  const { data, error } = await supabase.from('feed_posts').select(POST_SELECT).eq('id', id).maybeSingle();
  if (error || !data) return null;
  const [{ count: up }, { count: cCount }, { data: myVote }, { data: commentRows }] = await Promise.all([
    supabase.from('feed_votes').select('post_id', { count: 'exact', head: true }).eq('post_id', id),
    supabase.from('feed_comments').select('id', { count: 'exact', head: true }).eq('post_id', id),
    supabase.from('feed_votes').select('post_id').eq('post_id', id).eq('profile_id', me).maybeSingle(),
    supabase
      .from('feed_comments')
      .select('id,post_id,body,created_at,author_id, author:profiles(id,name,avatar_url)')
      .eq('post_id', id)
      .order('created_at', { ascending: true }),
  ]);

  const post = rowToPost(data as unknown as PostRow, me, { up: up ?? 0, comments: cCount ?? 0 }, !!myVote);
  const comments: FeedComment[] = ((commentRows as unknown as PostRow[]) ?? []).map((c) => ({
    id: c.id,
    postId: id,
    body: c.body,
    author: { id: c.author_id, name: c.author?.name ?? 'Member', avatar: c.author?.avatar_url ?? null },
    createdAt: c.created_at,
    mine: c.author_id === me,
  }));
  return { post, comments };
}

/** Create a post. Returns it (or null in mock write). */
export async function createPost(title: string, body: string): Promise<FeedPost> {
  const me = await uid();
  const t = title.trim();
  const b = body.trim();

  if (!supabase || !me) {
    seedMock();
    const id = `f-mock-${(mockSeq += 1)}`;
    const post: FeedPost = {
      id,
      title: t,
      body: b,
      author: { id: 'me', name: 'You' },
      createdAt: new Date().toISOString(),
      upvotes: 0,
      comments: 0,
      voted: false,
      mine: true,
    };
    mock.set(id, { post, comments: [] });
    return post;
  }

  const { data, error } = await supabase
    .from('feed_posts')
    .insert({ author_id: me, title: t, body: b })
    .select(POST_SELECT)
    .single();
  if (error) throw error;
  return rowToPost(data as unknown as PostRow, me, { up: 0, comments: 0 }, false);
}

/** Add a comment; the DB trigger notifies the post author. */
export async function addComment(postId: string, body: string): Promise<FeedComment | null> {
  const me = await uid();
  const b = body.trim();
  if (!b) return null;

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

/** Toggle the viewer's upvote. Returns the new state. */
export async function toggleVote(postId: string, currentlyVoted: boolean): Promise<boolean> {
  const me = await uid();
  if (!supabase || !me) {
    const m = mock.get(postId);
    if (m) {
      m.post.voted = !currentlyVoted;
      m.post.upvotes += currentlyVoted ? -1 : 1;
    }
    return !currentlyVoted;
  }
  if (currentlyVoted) {
    await supabase.from('feed_votes').delete().eq('post_id', postId).eq('profile_id', me);
    return false;
  }
  await supabase.from('feed_votes').insert({ post_id: postId, profile_id: me });
  return true;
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
