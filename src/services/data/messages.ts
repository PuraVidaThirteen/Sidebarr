import type { Person } from '@/data/types';
import { supabase } from '@/services/supabase/client';

const PROFILE_COLS = 'id,name,headline,company,location,avatar_url,interests,open_to';

type ProfileRow = {
  id: string;
  name: string | null;
  headline: string | null;
  company: string | null;
  location: string | null;
  avatar_url: string | null;
  interests: string[] | null;
  open_to: string[] | null;
};

type MessageRow = {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
};

export type ChatMessage = {
  id: string;
  senderId: string;
  recipientId: string;
  body: string;
  createdAt: string;
  mine: boolean;
};

function rowToPerson(r: ProfileRow): Person {
  return {
    id: r.id,
    name: r.name ?? 'Member',
    headline: r.headline ?? '',
    company: r.company ?? '',
    location: r.location ?? '',
    avatar: r.avatar_url ?? '',
    matchScore: 0,
    matchReason: '',
    interests: r.interests ?? [],
    mutualConnections: 0,
    openTo: r.open_to ?? [],
  };
}

function rowToMessage(r: MessageRow, me: string): ChatMessage {
  return {
    id: r.id,
    senderId: r.sender_id,
    recipientId: r.recipient_id,
    body: r.body,
    createdAt: r.created_at,
    mine: r.sender_id === me,
  };
}

/** Current user id, or null when there's no supabase client / session. */
async function currentUid(): Promise<string | null> {
  if (!supabase) return null;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user.id ?? null;
}

/**
 * Messages between the current user and `otherId`, oldest → newest.
 * Returns [] when there's no backend or session.
 */
export async function getMessages(otherId: string): Promise<ChatMessage[]> {
  const me = await currentUid();
  if (!supabase || !me) return [];

  const { data, error } = await supabase
    .from('messages')
    .select('id,sender_id,recipient_id,body,created_at,read_at')
    .or(
      `and(sender_id.eq.${me},recipient_id.eq.${otherId}),and(sender_id.eq.${otherId},recipient_id.eq.${me})`,
    )
    .order('created_at', { ascending: true });
  if (error) throw error;

  return (data as MessageRow[] | null)?.map((r) => rowToMessage(r, me)) ?? [];
}

/**
 * Send a message to `otherId`. No-op (null) when there's no backend/session or
 * the body is empty.
 */
export async function sendMessage(otherId: string, body: string): Promise<ChatMessage | null> {
  const trimmed = body.trim();
  const me = await currentUid();
  if (!supabase || !me || !trimmed) return null;

  const { data, error } = await supabase
    .from('messages')
    .insert({ sender_id: me, recipient_id: otherId, body: trimmed })
    .select('id,sender_id,recipient_id,body,created_at,read_at')
    .single();
  if (error) throw error;

  return rowToMessage(data as MessageRow, me);
}

/**
 * Stream new incoming messages from `otherId` into an open chat via Supabase
 * Realtime. The filter can only match one column, so we filter on
 * recipient_id=me and check sender_id===otherId in the callback. Returns an
 * unsubscribe function (a no-op when there's no backend/session).
 */
export function subscribeToConversation(
  otherId: string,
  onMessage: (m: ChatMessage) => void,
): () => void {
  const noop = () => {};
  if (!supabase) return noop;
  const client = supabase;

  let cancelled = false;
  let cleanup: () => void = noop;

  (async () => {
    const me = await currentUid();
    if (!me || cancelled) return;

    const channel = client
      .channel(`messages:${me}:${otherId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `recipient_id=eq.${me}` },
        (payload) => {
          const row = payload.new as MessageRow;
          if (row.sender_id === otherId) onMessage(rowToMessage(row, me));
        },
      )
      .subscribe();

    cleanup = () => {
      client.removeChannel(channel);
    };
    if (cancelled) cleanup();
  })();

  return () => {
    cancelled = true;
    cleanup();
  };
}

/**
 * Conversations for the inbox: the latest message per other party, with an
 * unread count and their profile. Sorted most-recent first. Returns [] when
 * there's no backend/session.
 */
export async function getConversations(): Promise<
  { person: Person; lastMessage: string; lastAt: string; unread: number }[]
> {
  const me = await currentUid();
  if (!supabase || !me) return [];

  const { data, error } = await supabase
    .from('messages')
    .select('id,sender_id,recipient_id,body,created_at,read_at')
    .order('created_at', { ascending: false });
  if (error) throw error;

  const rows = (data as MessageRow[] | null) ?? [];

  type Group = { lastMessage: string; lastAt: string; unread: number };
  const groups = new Map<string, Group>();
  for (const r of rows) {
    const otherId = r.sender_id === me ? r.recipient_id : r.sender_id;
    let g = groups.get(otherId);
    if (!g) {
      // rows are newest-first, so the first seen is the latest message.
      g = { lastMessage: r.body, lastAt: r.created_at, unread: 0 };
      groups.set(otherId, g);
    }
    if (r.recipient_id === me && r.read_at === null) g.unread += 1;
  }

  const otherIds = [...groups.keys()];
  if (otherIds.length === 0) return [];

  const people: Record<string, Person> = {};
  const { data: profiles } = await supabase.from('profiles').select(PROFILE_COLS).in('id', otherIds);
  (profiles as ProfileRow[] | null)?.forEach((p) => {
    people[p.id] = rowToPerson(p);
  });

  return otherIds
    .map((otherId) => {
      const person = people[otherId];
      const g = groups.get(otherId)!;
      if (!person) return null;
      return { person, lastMessage: g.lastMessage, lastAt: g.lastAt, unread: g.unread };
    })
    .filter((c): c is { person: Person; lastMessage: string; lastAt: string; unread: number } => c !== null)
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

/** Best-effort: mark messages from `otherId` to me as read. */
export async function markConversationRead(otherId: string): Promise<void> {
  try {
    const me = await currentUid();
    if (!supabase || !me) return;
    await supabase
      .from('messages')
      .update({ read_at: new Date().toISOString() })
      .eq('sender_id', otherId)
      .eq('recipient_id', me)
      .is('read_at', null);
  } catch {
    // best-effort; ignore
  }
}
