/** Personal invite codes. They leave out I, O, 0 and 1, which are easy to misread. */
const CODE = /^[A-HJ-NP-Z2-9]{8}$/;

/** The stored form of something typed or tapped, or null when it can't be a code. */
export function parseInviteCode(text: string): string | null {
  const code = text.trim().replace(/[\s-]/g, '').toUpperCase();
  return CODE.test(code) ? code : null;
}

/** "K7M2QXPB" as "K7M2-QXPB". */
export function showInviteCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
