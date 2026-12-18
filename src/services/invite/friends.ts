export type InviteMethod = { kind: 'phone' | 'email'; value: string; label?: string };
export type Friend = { id: string; name: string; methods: InviteMethod[] };

/** The parts of a phone contact this screen reads. */
export type PhoneContact = {
  id: string;
  fullName?: string | null;
  phones?: { number?: string | null; label?: string | null }[] | null;
  emails?: { address?: string | null; label?: string | null }[] | null;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const digitsOf = (text: string) => text.replace(/\D/g, '');

/** Lowercase with accents removed, so "jose" finds "José". */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** What someone typed, when it is a full phone number or email address. */
export function typedMethod(text: string): InviteMethod | null {
  const value = text.trim();
  if (EMAIL.test(value)) return { kind: 'email', value };
  const digits = digitsOf(value);
  if (/^\+?[\d\s().-]+$/.test(value) && digits.length >= 7 && digits.length <= 15) return { kind: 'phone', value };
  return null;
}

/** Contacts that can be reached, sorted by name, with repeated numbers and emails dropped. */
export function toFriends(contacts: PhoneContact[]): Friend[] {
  return contacts
    .map((contact) => {
      const methods = new Map<string, InviteMethod>();
      for (const phone of contact.phones ?? []) {
        const value = phone.number?.trim();
        const key = value ? digitsOf(value) : '';
        if (value && key && !methods.has(key)) methods.set(key, { kind: 'phone', value, label: phone.label ?? undefined });
      }
      for (const email of contact.emails ?? []) {
        const value = email.address?.trim();
        const key = value?.toLowerCase();
        if (value && key && !methods.has(key)) methods.set(key, { kind: 'email', value, label: email.label ?? undefined });
      }
      const list = [...methods.values()];
      return { id: contact.id, name: contact.fullName?.trim() || list[0]?.value || '', methods: list };
    })
    .filter((friend) => friend.methods.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Every word must start a name or appear in an email. Digits also search phone numbers. */
export function searchFriends(friends: Friend[], query: string): Friend[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return friends;
  const digits = /^\+?[\d\s().-]+$/.test(query.trim()) ? digitsOf(query) : '';
  return friends.filter((friend) => {
    if (digits.length >= 3 && friend.methods.some((m) => m.kind === 'phone' && digitsOf(m.value).includes(digits))) return true;
    const names = fold(friend.name).split(/[\s-]+/);
    const emails = friend.methods.filter((m) => m.kind === 'email').map((m) => m.value.toLowerCase());
    return words.every((word) => names.some((n) => n.startsWith(word)) || emails.some((e) => e.includes(word)));
  });
}

/** Opens the phone's own Messages or Mail with the invite filled in. Nothing is sent until the user sends it. */
export function inviteUrl(method: InviteMethod, message: string, os: string): string {
  const body = encodeURIComponent(message);
  if (method.kind === 'email') {
    return `mailto:${encodeURIComponent(method.value)}?subject=${encodeURIComponent('Join me on Sidebarr')}&body=${body}`;
  }
  const number = (method.value.trim().startsWith('+') ? '+' : '') + digitsOf(method.value);
  // iOS separates the body with "&", Android with "?".
  return `sms:${number}${os === 'ios' ? '&' : '?'}body=${body}`;
}
