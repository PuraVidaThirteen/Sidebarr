/**
 * The link inside a member's QR code. It is the app's own profile deep link, so
 * a phone's built-in camera can open it as well as the in-app scanner.
 */
const PREFIX = 'gather://person/';

export function connectCodeFor(userId: string): string {
  return `${PREFIX}${encodeURIComponent(userId)}`;
}

/** The member id in a scanned code, or null when it isn't a Sidebarr code. */
export function parseConnectCode(raw: string): string | null {
  const match = /^gather:\/\/person\/([\w-]{1,64})\/?$/i.exec(raw.trim());
  return match ? match[1] : null;
}
