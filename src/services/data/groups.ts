import type { GroupMessage, GroupThread, Person } from '@/data/types';
import { supabase } from '@/services/supabase/client';

type CreateArgs = {
  title: string;
  eventId?: string | null;
  members: Person[]; // everyone except the creator
  firstMessage: string;
};

// In-memory store, used only when the app has no backend at all (demo mode).
// With a backend, a missing session is an error: a chat kept here would look
// real but never reach anyone, and would vanish when the app closed.
const SESSION_EXPIRED = 'Your session has expired. Sign out and back in, then try again.';
const mockStore = new Map<string, { thread: GroupThread; messages: GroupMessage[] }>();
let mockSeq = 0;

async function currentUid(): Promise<string | null> {
  if (!supabase) return null;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user.id ?? null;
}

/**
 * Create a group thread, add its members, and post the opening message.
 * Returns the new thread id. Uses an in-memory thread only in demo mode.
 */
export async function createGroupThread(args: CreateArgs): Promise<string> {
  const me = await currentUid();
  if (supabase && !me) throw new Error(SESSION_EXPIRED);

  if (!supabase || !me) {
    const id = `g-mock-${(mockSeq += 1)}`;
    const now = new Date().toISOString();
    mockStore.set(id, {
      thread: { id, title: args.title, eventId: args.eventId ?? null, members: args.members, createdBy: 'me' },
      messages: [{ id: `${id}-m0`, threadId: id, senderId: 'me', body: args.firstMessage, createdAt: now, mine: true }],
    });
    return id;
  }

  const { data: thread, error } = await supabase
    .from('group_threads')
    .insert({ title: args.title, event_id: args.eventId ?? null, created_by: me })
    .select('id')
    .single();
  if (error) throw error;
  const threadId = (thread as { id: string }).id;

  const memberRows = [{ thread_id: threadId, profile_id: me }, ...args.members.map((p) => ({ thread_id: threadId, profile_id: p.id }))];
  const { error: memberErr } = await supabase.from('group_members').insert(memberRows);
  if (memberErr) throw memberErr;

  const { error: msgErr } = await supabase
    .from('group_messages')
    .insert({ thread_id: threadId, sender_id: me, body: args.firstMessage });
  if (msgErr) throw msgErr;

  return threadId;
}

const PROFILE_COLS = 'id,name,headline,company,location,avatar_url,interests,open_to';

function rowToPerson(r: Record<string, unknown>): Person {
  return {
    id: r.id as string,
    name: (r.name as string) ?? 'Member',
    headline: (r.headline as string) ?? '',
    company: (r.company as string) ?? '',
    location: (r.location as string) ?? '',
    avatar: (r.avatar_url as string) ?? '',
    matchScore: 0,
    matchReason: '',
    interests: (r.interests as string[]) ?? [],
    mutualConnections: 0,
    openTo: (r.open_to as string[]) ?? [],
  };
}

/** Thread metadata + members (excluding the current user). */
export async function getGroupThread(id: string): Promise<GroupThread | null> {
  const me = await currentUid();
  if (!supabase) return mockStore.get(id)?.thread ?? null;
  if (!me) throw new Error(SESSION_EXPIRED);

  const { data: thread, error } = await supabase
    .from('group_threads')
    .select('id,title,event_id,created_by')
    .eq('id', id)
    .maybeSingle();
  if (error || !thread) return null;

  const { data: memberRows } = await supabase.from('group_members').select('profile_id').eq('thread_id', id);
  const otherIds = (memberRows ?? []).map((m) => (m as { profile_id: string }).profile_id).filter((pid) => pid !== me);

  let members: Person[] = [];
  if (otherIds.length) {
    const { data: profiles } = await supabase.from('profiles').select(PROFILE_COLS).in('id', otherIds);
    members = ((profiles as Record<string, unknown>[] | null) ?? []).map(rowToPerson);
  }

  const t = thread as { id: string; title: string; event_id: string | null; created_by: string };
  return { id: t.id, title: t.title, eventId: t.event_id, members, createdBy: t.created_by };
}

/** Messages in a thread, oldest → newest. */
export async function getGroupMessages(id: string): Promise<GroupMessage[]> {
  const me = await currentUid();
  if (!supabase) return mockStore.get(id)?.messages ?? [];
  if (!me) throw new Error(SESSION_EXPIRED);

  const { data, error } = await supabase
    .from('group_messages')
    .select('id,thread_id,sender_id,body,created_at')
    .eq('thread_id', id)
    .order('created_at', { ascending: true });
  if (error) throw error;

  return ((data as Record<string, unknown>[] | null) ?? []).map((r) => ({
    id: r.id as string,
    threadId: r.thread_id as string,
    senderId: r.sender_id as string,
    body: r.body as string,
    createdAt: r.created_at as string,
    mine: (r.sender_id as string) === me,
  }));
}

/** Post a message to a thread. Returns the saved message (or null in mock). */
export async function sendGroupMessage(id: string, body: string): Promise<GroupMessage | null> {
  const trimmed = body.trim();
  if (!trimmed) return null;
  const me = await currentUid();
  if (supabase && !me) throw new Error(SESSION_EXPIRED);

  if (!supabase || !me) {
    const store = mockStore.get(id);
    if (!store) return null;
    const msg: GroupMessage = {
      id: `${id}-m${store.messages.length}`,
      threadId: id,
      senderId: 'me',
      body: trimmed,
      createdAt: new Date().toISOString(),
      mine: true,
    };
    store.messages.push(msg);
    return msg;
  }

  const { data, error } = await supabase
    .from('group_messages')
    .insert({ thread_id: id, sender_id: me, body: trimmed })
    .select('id,thread_id,sender_id,body,created_at')
    .single();
  if (error) throw error;
  const r = data as Record<string, unknown>;
  return {
    id: r.id as string,
    threadId: r.thread_id as string,
    senderId: r.sender_id as string,
    body: r.body as string,
    createdAt: r.created_at as string,
    mine: true,
  };
}

/** A group thread summarized for the Messages inbox. */
export type GroupSummary = {
  id: string;
  title: string;
  members: { id: string; name: string; avatar?: string | null }[];
  lastMessage: string;
  lastAt: string;
};

/** The current user's group threads, most-recent first — for the inbox. */
export async function getMyGroupThreads(): Promise<GroupSummary[]> {
  const me = await currentUid();
  if (supabase && !me) throw new Error(SESSION_EXPIRED);

  if (!supabase || !me) {
    return [...mockStore.values()]
      .map(({ thread, messages }) => {
        const last = messages[messages.length - 1];
        return {
          id: thread.id,
          title: thread.title,
          members: thread.members.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar })),
          lastMessage: last?.body ?? '',
          lastAt: last?.createdAt ?? new Date().toISOString(),
        };
      })
      .sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  }

  const { data: mine } = await supabase.from('group_members').select('thread_id').eq('profile_id', me);
  const threadIds = [...new Set((mine ?? []).map((r) => (r as { thread_id: string }).thread_id))];
  if (threadIds.length === 0) return [];

  const [{ data: threads }, { data: memberRows }, { data: msgs }] = await Promise.all([
    supabase.from('group_threads').select('id,title').in('id', threadIds),
    supabase.from('group_members').select('thread_id,profile_id').in('thread_id', threadIds),
    supabase.from('group_messages').select('thread_id,body,created_at').in('thread_id', threadIds).order('created_at', { ascending: false }),
  ]);

  // Latest message per thread (msgs is newest-first).
  const latest = new Map<string, { body: string; created_at: string }>();
  ((msgs as { thread_id: string; body: string; created_at: string }[] | null) ?? []).forEach((m) => {
    if (!latest.has(m.thread_id)) latest.set(m.thread_id, { body: m.body, created_at: m.created_at });
  });

  // Member profiles (excluding me) per thread.
  const rows = (memberRows as { thread_id: string; profile_id: string }[] | null) ?? [];
  const otherIds = [...new Set(rows.map((r) => r.profile_id).filter((pid) => pid !== me))];
  const people: Record<string, { name: string; avatar: string | null }> = {};
  if (otherIds.length) {
    const { data: profiles } = await supabase.from('profiles').select('id,name,avatar_url').in('id', otherIds);
    ((profiles as { id: string; name: string | null; avatar_url: string | null }[] | null) ?? []).forEach((p) => {
      people[p.id] = { name: p.name ?? 'Member', avatar: p.avatar_url };
    });
  }
  const membersByThread = new Map<string, GroupSummary['members']>();
  rows.forEach((r) => {
    if (r.profile_id === me) return;
    const p = people[r.profile_id];
    if (!p) return;
    const arr = membersByThread.get(r.thread_id) ?? [];
    arr.push({ id: r.profile_id, name: p.name, avatar: p.avatar });
    membersByThread.set(r.thread_id, arr);
  });

  return ((threads as { id: string; title: string }[] | null) ?? [])
    .map((t) => {
      const l = latest.get(t.id);
      return {
        id: t.id,
        title: t.title,
        members: membersByThread.get(t.id) ?? [],
        lastMessage: l?.body ?? '',
        lastAt: l?.created_at ?? '',
      };
    })
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

/** Stream new messages in a thread via Realtime. Returns an unsubscribe fn. */
export function subscribeToGroup(id: string, onMessage: (m: GroupMessage) => void): () => void {
  const noop = () => {};
  if (!supabase) return noop;
  const client = supabase;
  let cancelled = false;
  let cleanup: () => void = noop;

  (async () => {
    const me = await currentUid();
    if (!me || cancelled) return;
    const channel = client
      .channel(`group:${id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'group_messages', filter: `thread_id=eq.${id}` },
        (payload) => {
          const r = payload.new as Record<string, unknown>;
          if ((r.sender_id as string) === me) return; // already shown optimistically
          onMessage({
            id: r.id as string,
            threadId: r.thread_id as string,
            senderId: r.sender_id as string,
            body: r.body as string,
            createdAt: r.created_at as string,
            mine: false,
          });
        },
      )
      .subscribe();
    cleanup = () => client.removeChannel(channel);
    if (cancelled) cleanup();
  })();

  return () => {
    cancelled = true;
    cleanup();
  };
}
