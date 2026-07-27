import { authConfig } from '@/config/auth';
import type { AuthProviderId, User } from '@/data/types';

/**
 * Backend-mediated auth. GitHub and LinkedIn require a client secret to trade an
 * authorization code for tokens, and email needs a mail sender — all of which
 * must live server-side. These call the Network auth backend, which owns the
 * secrets, verifies with the provider, and returns a normalized Network `User`.
 *
 * The backend contract itself is being designed in a separate thread; these are
 * the client halves, written against the expected endpoints.
 */

type ExchangeArgs = {
  provider: Extract<AuthProviderId, 'github' | 'linkedin'>;
  code: string;
  redirectUri: string;
  codeVerifier?: string;
};

async function postJson(path: string, body: unknown): Promise<User> {
  if (!authConfig.backendUrl) {
    throw new Error('Auth backend URL is not configured (EXPO_PUBLIC_AUTH_API_URL).');
  }
  const res = await fetch(`${authConfig.backendUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Auth request to ${path} failed: ${res.status}`);
  }
  const data = (await res.json()) as { user: User };
  return data.user;
}

/** Trade an OAuth authorization code for a Network session (GitHub / LinkedIn). */
export function exchangeCode({ provider, code, redirectUri, codeVerifier }: ExchangeArgs): Promise<User> {
  return postJson(`/auth/${provider}`, { code, redirectUri, codeVerifier });
}

/** Kick off email sign-in (magic link / OTP). Returns when the mail is sent. */
export async function startEmailSignIn(email: string): Promise<void> {
  if (!authConfig.backendUrl) {
    throw new Error('Auth backend URL is not configured (EXPO_PUBLIC_AUTH_API_URL).');
  }
  const res = await fetch(`${authConfig.backendUrl}/auth/email/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) throw new Error(`Email sign-in failed: ${res.status}`);
}
