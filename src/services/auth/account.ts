import type { AuthProviderId } from '@/data/types';

export type IdentityLike = {
  provider?: string;
  last_sign_in_at?: string | null;
  updated_at?: string | null;
};

function mapProvider(raw?: string | null): AuthProviderId | null {
  if (!raw) return null;
  if (raw === 'google') return 'google';
  if (raw === 'github') return 'github';
  if (raw === 'apple') return 'apple';
  if (raw === 'linkedin' || raw === 'linkedin_oidc') return 'linkedin';
  if (raw === 'email') return 'email';
  return null;
}

/**
 * The provider for this session. Supabase keeps the first provider on the
 * account forever, so a later LinkedIn or Apple sign-in still looks like GitHub
 * unless we use the identity that signed in most recently.
 */
export function sessionProvider(appProvider?: string | null, identities?: IdentityLike[] | null): AuthProviderId {
  const ranked = [...(identities ?? [])].sort((a, b) => {
    const at = Date.parse(a.last_sign_in_at ?? a.updated_at ?? '') || 0;
    const bt = Date.parse(b.last_sign_in_at ?? b.updated_at ?? '') || 0;
    return bt - at;
  });
  for (const identity of ranked) {
    const mapped = mapProvider(identity.provider);
    if (mapped) return mapped;
  }
  return mapProvider(appProvider) ?? 'email';
}

/** Email local-part and the signup fallback are not a name the person chose. */
export function isPlaceholderName(name?: string | null, email?: string | null): boolean {
  const trimmed = name?.trim() ?? '';
  if (!trimmed || trimmed === 'New member') return true;
  const local = email?.split('@')[0]?.trim();
  return !!local && trimmed.toLowerCase() === local.toLowerCase();
}

/** A first sign-in has created_at and last_sign_in_at at the same moment. */
export const FIRST_SIGN_IN_WINDOW_MS = 2 * 60 * 1000;

export function isFirstSignIn(
  createdAt?: string | null,
  lastSignInAt?: string | null,
  windowMs = FIRST_SIGN_IN_WINDOW_MS,
): boolean {
  if (!createdAt) return false;
  const created = Date.parse(createdAt);
  if (Number.isNaN(created)) return false;
  const last = lastSignInAt ? Date.parse(lastSignInAt) : created;
  if (Number.isNaN(last)) return false;
  return Math.abs(last - created) <= windowMs;
}

/**
 * Setup runs for a brand-new account that has not finished onboarding.
 * An account that has signed in before goes straight into the app, even if
 * onboarded_at was never written.
 */
export function needsSetup(
  onboardedAt: string | null | undefined,
  createdAt?: string | null,
  lastSignInAt?: string | null,
): boolean {
  if (onboardedAt) return false;
  return isFirstSignIn(createdAt, lastSignInAt);
}

export type AuthIntent = 'login' | 'signup';

export function authIntent(mode?: string | string[]): AuthIntent {
  const value = Array.isArray(mode) ? mode[0] : mode;
  return value === 'signup' ? 'signup' : 'login';
}

/** Log-in must not look like a successful sign-up when the email has no account. */
export function emailAuthError(message: string, intent: AuthIntent): string {
  if (intent !== 'login') return message;
  const lower = message.toLowerCase();
  if (
    lower.includes('not found') ||
    lower.includes('signups not allowed') ||
    lower.includes('user not found') ||
    lower.includes('otp_disabled')
  ) {
    return 'No account for that email yet. Go back and choose Get started.';
  }
  return message;
}

/** Password sign-in should not surface the raw provider error. */
export function passwordAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login') || lower.includes('invalid credentials')) {
    return "That email and password didn't match.";
  }
  return message;
}
