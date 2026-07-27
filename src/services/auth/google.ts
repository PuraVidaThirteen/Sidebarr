import type { ProviderProfile } from './types';

type GoogleUserInfo = {
  sub: string;
  name?: string;
  email?: string;
  picture?: string;
};

/**
 * Fetch the Google profile using the access token from the auth flow.
 * Google is safe to complete fully client-side (no client secret), so we read
 * the userinfo endpoint directly rather than round-tripping the backend.
 */
export async function fetchGoogleProfile(accessToken: string): Promise<ProviderProfile> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Google userinfo failed: ${res.status}`);
  const info = (await res.json()) as GoogleUserInfo;
  return {
    provider: 'google',
    subjectId: info.sub,
    name: info.name,
    email: info.email,
    avatar: info.picture ?? null,
  };
}
