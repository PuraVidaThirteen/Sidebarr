import { parseCsv } from '@/utils/csv';
import { supabase } from '@/services/supabase/client';

export type ImportedContact = {
  id?: string;
  name: string;
  email?: string;
  company?: string;
  position?: string;
  profileUrl?: string;
  connectedOn?: string; // ISO date (YYYY-MM-DD)
};

function toIsoDate(raw?: string): string | undefined {
  if (!raw) return undefined;
  const t = Date.parse(raw); // LinkedIn uses e.g. "18 Jul 2024"
  if (Number.isNaN(t)) return undefined;
  return new Date(t).toISOString().slice(0, 10);
}

/**
 * Parse a LinkedIn "Connections.csv" export into contacts.
 *
 * LinkedIn's export has a few preamble/notes lines before the real header row
 * (`First Name,Last Name,URL,Email Address,Company,Position,Connected On`), so
 * we locate the header rather than assuming row 0.
 */
export function parseLinkedInCsv(text: string): ImportedContact[] {
  const rows = parseCsv(text);
  const headerIdx = rows.findIndex((r) => r[0]?.trim().toLowerCase() === 'first name');
  if (headerIdx === -1) return [];

  const header = rows[headerIdx].map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const iFirst = col('first name');
  const iLast = col('last name');
  const iUrl = col('url');
  const iEmail = col('email address');
  const iCompany = col('company');
  const iPosition = col('position');
  const iConnected = col('connected on');

  const contacts: ImportedContact[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const at = (idx: number) => (idx >= 0 ? (r[idx] ?? '').trim() : '');
    const name = `${at(iFirst)} ${at(iLast)}`.trim();
    const company = at(iCompany);
    const email = at(iEmail);
    if (!name && !company && !email) continue; // skip blank rows
    contacts.push({
      name: name || email || company || 'Unknown',
      email: email || undefined,
      company: company || undefined,
      position: at(iPosition) || undefined,
      profileUrl: at(iUrl) || undefined,
      connectedOn: toIsoDate(at(iConnected)),
    });
  }
  return contacts;
}

/** Persist imported contacts for the signed-in user. Returns how many were saved. */
export async function importContacts(contacts: ImportedContact[], source = 'linkedin'): Promise<number> {
  if (!supabase) throw new Error('Sign in with a backend to import contacts.');
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error('You need to be signed in to import contacts.');

  const rows = contacts.map((c) => ({
    owner_id: session.user.id,
    source,
    name: c.name,
    email: c.email ?? null,
    company: c.company ?? null,
    position: c.position ?? null,
    profile_url: c.profileUrl ?? null,
    connected_on: c.connectedOn ?? null,
  }));

  // Upsert so re-importing the same export doesn't duplicate.
  const { error } = await supabase
    .from('imported_contacts')
    .upsert(rows, { onConflict: 'owner_id,source,name,company', ignoreDuplicates: true });
  if (error) throw error;
  return rows.length;
}

/** The signed-in user's imported contacts, most recently connected first. */
export async function getImportedContacts(): Promise<ImportedContact[]> {
  if (!supabase) return [];
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return [];

  const { data, error } = await supabase
    .from('imported_contacts')
    .select('id,name,email,company,position,profile_url,connected_on')
    .eq('owner_id', session.user.id)
    .order('connected_on', { ascending: false, nullsFirst: false });
  if (error) throw error;

  return (data ?? []).map((r) => ({
    id: r.id as string,
    name: r.name as string,
    email: (r.email as string) ?? undefined,
    company: (r.company as string) ?? undefined,
    position: (r.position as string) ?? undefined,
    profileUrl: (r.profile_url as string) ?? undefined,
    connectedOn: (r.connected_on as string) ?? undefined,
  }));
}
