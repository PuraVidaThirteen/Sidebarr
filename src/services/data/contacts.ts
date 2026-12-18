import { supabase } from '@/services/supabase/client';

import {
  contactIdentity,
  dedupeContacts,
  definedText,
  partitionImported,
  type ConnectionEdge,
  type ImportedContact,
  type ProfileLink,
  type SidebarrMatch,
} from './contacts-import';

export {
  contactIdentity,
  dedupeContacts,
  inviteMessage,
  MAX_INVITE,
  parseLinkedInCsv,
  partitionImported,
  type ConnectionEdge,
  type ImportedContact,
  type ProfileLink,
  type SidebarrMatch,
} from './contacts-import';

const PAGE = 1000;
const WRITE_CHUNK = 400;
const SOURCE = 'linkedin';

type PageResult<T> = { data: T[] | null; error: { message: string } | null };

async function fetchPages<T>(load: (from: number, to: number) => Promise<PageResult<T>>): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await load(from, from + PAGE - 1);
    if (error) throw error;
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < PAGE) break;
  }
  return all;
}

function missingColumn(message: string, column: string): boolean {
  return new RegExp(column, 'i').test(message) && /column|schema cache/i.test(message);
}

type ContactRow = {
  id: string;
  name: string;
  email: string | null;
  company: string | null;
  position: string | null;
  profile_url: string | null;
  connected_on: string | null;
  invited_at?: string | null;
  identity?: string | null;
};

function rowToContact(row: ContactRow): ImportedContact {
  const contact = {
    id: row.id,
    name: row.name,
    email: definedText(row.email),
    company: definedText(row.company),
    position: definedText(row.position),
    profileUrl: definedText(row.profile_url),
    connectedOn: row.connected_on ?? undefined,
    invitedAt: row.invited_at ?? undefined,
  };
  return { ...contact, identity: row.identity || contactIdentity(contact) };
}

/** Persist imported contacts for the signed-in user. Returns how many distinct people were sent. */
export async function importContacts(contacts: ImportedContact[], source = SOURCE): Promise<number> {
  if (!supabase) throw new Error('Sign in with a backend to import contacts.');
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error('You need to be signed in to import contacts.');

  const unique = dedupeContacts(contacts);
  const rows = unique.map((c) => ({
    owner_id: session.user.id,
    source,
    name: c.name,
    email: c.email ?? null,
    company: c.company ?? null,
    position: c.position ?? null,
    profile_url: c.profileUrl ?? null,
    connected_on: c.connectedOn ?? null,
    identity: c.identity,
  }));

  for (let i = 0; i < rows.length; i += WRITE_CHUNK) {
    const { error } = await supabase
      .from('imported_contacts')
      .upsert(rows.slice(i, i + WRITE_CHUNK), { onConflict: 'owner_id,source,identity' });
    if (error && missingColumn(error.message, 'identity')) {
      throw new Error('Run db/imported-contacts.sql in the Supabase SQL editor, then import the file again.');
    }
    if (error) throw error;
  }
  return rows.length;
}

type ProfileRow = { id: string; name: string | null; linkedin_url: string | null };
type EdgeRow = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined';
};

/** The signed-in user's imported contacts, with Sidebarr matches filled in. */
export async function getImportedContacts(): Promise<ImportedContact[]> {
  if (!supabase) return [];
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return [];

  const contacts = await fetchContactRows();
  const [profiles, edges] = await Promise.all([fetchProfileLinks(), fetchEdges()]);
  const { onSidebarr, notHere } = partitionImported(contacts, profiles, edges, session.user.id);
  return [...onSidebarr, ...notHere];
}

async function fetchContactRows(): Promise<ImportedContact[]> {
  const full = 'id,name,email,company,position,profile_url,connected_on,invited_at,identity';
  const base = 'id,name,email,company,position,profile_url,connected_on';

  const load = (columns: string) =>
    fetchPages(async (from, to) => {
      const { data, error } = await supabase!
        .from('imported_contacts')
        .select(columns)
        .order('connected_on', { ascending: false, nullsFirst: false })
        .order('id')
        .range(from, to);
      return { data: (data ?? null) as ContactRow[] | null, error };
    });

  try {
    return (await load(full)).map(rowToContact);
  } catch (error) {
    const message = error instanceof Error ? error.message : String((error as { message?: string }).message ?? '');
    if (missingColumn(message, 'identity') || missingColumn(message, 'invited_at')) {
      return (await load(base)).map(rowToContact);
    }
    throw error;
  }
}

async function fetchProfileLinks(): Promise<ProfileLink[]> {
  const rows = await fetchPages(async (from, to) => {
    const { data, error } = await supabase!
      .from('profiles')
      .select('id,name,linkedin_url')
      .not('linkedin_url', 'is', null)
      .order('id')
      .range(from, to);
    return { data: (data ?? null) as ProfileRow[] | null, error };
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name ?? 'Member',
    linkedinUrl: row.linkedin_url,
  }));
}

async function fetchEdges(): Promise<ConnectionEdge[]> {
  const rows = await fetchPages(async (from, to) => {
    const { data, error } = await supabase!
      .from('connections')
      .select('id,requester_id,addressee_id,status')
      .order('id')
      .range(from, to);
    return { data: (data ?? null) as EdgeRow[] | null, error };
  });
  return rows.map((row) => ({
    id: row.id,
    requesterId: row.requester_id,
    addresseeId: row.addressee_id,
    status: row.status,
  }));
}

/** Send a normal connection request, or accept one they already sent. */
export async function requestImportedConnection(match: SidebarrMatch): Promise<void> {
  if (!supabase) throw new Error('Sign in with a backend to connect.');
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error('You need to be signed in to connect.');
  if (match.status === 'pending' || match.status === 'connected') return;

  if (match.status === 'incoming' && match.connectionId) {
    const { error } = await supabase
      .from('connections')
      .update({ status: 'accepted', updated_at: new Date().toISOString() })
      .eq('id', match.connectionId);
    if (error) throw error;
    return;
  }

  const patch = {
    status: 'pending' as const,
    context: 'From your LinkedIn import',
    updated_at: new Date().toISOString(),
  };
  if (match.connectionId) {
    const { error } = await supabase.from('connections').update(patch).eq('id', match.connectionId);
    if (error) throw error;
    return;
  }

  const { error } = await supabase.from('connections').insert({
    requester_id: session.user.id,
    addressee_id: match.profileId,
    status: 'pending',
    context: 'From your LinkedIn import',
  });
  if (!error) return;
  if (error.code !== '23505') throw error;
  const { error: updateError } = await supabase
    .from('connections')
    .update(patch)
    .eq('requester_id', session.user.id)
    .eq('addressee_id', match.profileId);
  if (updateError) throw updateError;
}

/** Remember that the user explicitly invited these people. No message is sent from here. */
export async function markContactsInvited(ids: string[]): Promise<void> {
  if (!supabase || ids.length === 0) return;
  const { error } = await supabase
    .from('imported_contacts')
    .update({ invited_at: new Date().toISOString() })
    .in('id', ids);
  if (error && missingColumn(error.message, 'invited_at')) return;
  if (error) throw error;
}
