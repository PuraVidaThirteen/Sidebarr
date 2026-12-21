import { linkedinSlug } from '../profile/outline';
import { parseCsv } from '../../utils/csv';
import { showInviteCode } from '../../utils/invite-code';

export type ImportedContact = {
  id?: string;
  name: string;
  email?: string;
  company?: string;
  position?: string;
  profileUrl?: string;
  connectedOn?: string; // ISO date (YYYY-MM-DD)
  invitedAt?: string;
  identity: string;
  match?: SidebarrMatch;
};

export type SidebarrMatch = {
  profileId: string;
  connectionId?: string;
  /** `none` means they have an account and no live request. A declined row still carries connectionId. */
  status: 'none' | 'pending' | 'incoming' | 'connected';
};

export type ProfileLink = { id: string; name: string; linkedinUrl?: string | null };

export type ConnectionEdge = {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: 'pending' | 'accepted' | 'declined';
};

/** One share sheet, not a blast. */
export const MAX_INVITE = 20;

function toIsoDate(raw?: string): string | undefined {
  if (!raw) return undefined;
  const t = Date.parse(raw); // LinkedIn uses "18 Jul 2024" or "November 30, 2026"
  if (Number.isNaN(t)) return undefined;
  return new Date(t).toISOString().slice(0, 10);
}

export function definedText(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/** Stable dedupe key. A LinkedIn slug wins over email, then name. */
export function contactIdentity(contact: {
  name: string;
  email?: string;
  company?: string;
  profileUrl?: string;
}): string {
  const slug = linkedinSlug(contact.profileUrl);
  if (slug) return `in:${slug}`;
  const email = contact.email?.trim().toLowerCase();
  if (email) return `email:${email}`;
  return `name:${contact.name.trim().toLowerCase()}|${(contact.company ?? '').trim().toLowerCase()}`;
}

/** Last copy of a repeated person wins. */
export function dedupeContacts(contacts: ImportedContact[]): ImportedContact[] {
  const byIdentity = new Map<string, ImportedContact>();
  for (const contact of contacts) byIdentity.set(contact.identity, contact);
  return [...byIdentity.values()];
}

/** Public store listings. Shared invites point here so people can download Sidebarr. */
export const SIDEBARR_APP_STORE_URL = 'https://apps.apple.com/app/sidebarr/id6829309201';
export const SIDEBARR_PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.puravidasoftware.sidebarr';

/**
 * With a code, whoever gets this can connect with the sender right after joining.
 * `withPlayStore` adds the Google Play link. Only Android sends it until the
 * Play listing is public; then pass true everywhere.
 */
export function inviteMessage(names: string[], code?: string | null, withPlayStore = false): string {
  const first = names.length === 1 ? names[0]?.trim().split(/\s+/)[0] : '';
  const hello = first ? `Hi ${first} — ` : '';
  const download = withPlayStore
    ? `Download Sidebarr:\niPhone: ${SIDEBARR_APP_STORE_URL}\nAndroid: ${SIDEBARR_PLAY_STORE_URL}`
    : `Download Sidebarr: ${SIDEBARR_APP_STORE_URL}`;
  const message = `${hello}I'm on Sidebarr and would like to connect with you there.\n${download}`;
  if (!code) return message;
  return `${message}\nThen open People, tap Find someone, and enter my invite code: ${showInviteCode(code)}`;
}

/**
 * Parse a LinkedIn connections export.
 *
 * The official archive has a notes preamble, then
 * `First Name,Last Name,URL,Email Address,Company,Position,Connected On`.
 * A simpler export uses `Name,Headline,Connected on,Profile URL`.
 */
export function parseLinkedInCsv(text: string): ImportedContact[] {
  const rows = parseCsv(text);
  const headerIdx = rows.findIndex((r) => {
    const first = r[0]?.trim().toLowerCase();
    return first === 'first name' || first === 'name';
  });
  if (headerIdx === -1) return [];

  const header = rows[headerIdx].map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const simple = col('first name') < 0;
  const iFirst = col('first name');
  const iLast = col('last name');
  const iName = col('name');
  const iUrl = col('url') >= 0 ? col('url') : col('profile url');
  const iEmail = col('email address');
  const iCompany = col('company');
  const iPosition = col('position') >= 0 ? col('position') : col('headline');
  const iConnected = col('connected on');

  const contacts: ImportedContact[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const at = (idx: number) => (idx >= 0 ? (r[idx] ?? '').trim() : '');
    const name = simple ? at(iName) : `${at(iFirst)} ${at(iLast)}`.trim();
    const company = definedText(at(iCompany));
    const email = definedText(at(iEmail));
    if (!name && !company && !email) continue;
    const contact = {
      name: name || email || company || 'Unknown',
      email,
      company,
      position: definedText(at(iPosition)),
      profileUrl: definedText(at(iUrl)),
      connectedOn: toIsoDate(at(iConnected)),
    };
    contacts.push({ ...contact, identity: contactIdentity(contact) });
  }
  return dedupeContacts(contacts);
}

/**
 * People from this import who already have a Sidebarr account, matched on
 * LinkedIn slug. Nothing here creates a connection.
 */
export function partitionImported(
  contacts: ImportedContact[],
  profiles: ProfileLink[],
  edges: ConnectionEdge[],
  me: string,
): { onSidebarr: ImportedContact[]; notHere: ImportedContact[] } {
  const bySlug = new Map<string, ProfileLink>();
  for (const profile of profiles) {
    if (profile.id === me) continue;
    const slug = linkedinSlug(profile.linkedinUrl);
    if (slug && !bySlug.has(slug)) bySlug.set(slug, profile);
  }

  const byPerson = new Map<string, ConnectionEdge>();
  for (const edge of edges) {
    const other = edge.requesterId === me ? edge.addresseeId : edge.requesterId;
    const current = byPerson.get(other);
    if (!current || edge.status === 'accepted') byPerson.set(other, edge);
  }

  const onSidebarr: ImportedContact[] = [];
  const notHere: ImportedContact[] = [];
  for (const contact of contacts) {
    const slug = contact.identity.startsWith('in:') ? contact.identity.slice(3) : linkedinSlug(contact.profileUrl);
    const profile = slug ? bySlug.get(slug) : undefined;
    if (!profile) {
      notHere.push(contact);
      continue;
    }
    const edge = byPerson.get(profile.id);
    let status: SidebarrMatch['status'] = 'none';
    if (edge?.status === 'accepted') status = 'connected';
    else if (edge?.status === 'pending') status = edge.addresseeId === me ? 'incoming' : 'pending';
    onSidebarr.push({
      ...contact,
      match: {
        profileId: profile.id,
        connectionId: edge?.id,
        status,
      },
    });
  }
  return { onSidebarr, notHere };
}
