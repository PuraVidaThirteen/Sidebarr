/**
 * Which login methods are live.
 *
 * Every social login goes through **Supabase Auth as the OAuth broker**, so no
 * client secrets ever ship in the app — they're configured server-side in the
 * Supabase dashboard (Authentication → Providers). Each provider stays off
 * until you configure it there and flip its `EXPO_PUBLIC_AUTH_*` flag to `true`
 * (see `.env.example`). Until then its button falls back to a guest session, so
 * the app is always usable.
 */
const on = (v?: string) => v === 'true';

export type SocialProvider = 'google' | 'github' | 'linkedin' | 'apple';

const providers: Record<SocialProvider, boolean> = {
  google: on(process.env.EXPO_PUBLIC_AUTH_GOOGLE),
  github: on(process.env.EXPO_PUBLIC_AUTH_GITHUB),
  linkedin: on(process.env.EXPO_PUBLIC_AUTH_LINKEDIN),
  apple: on(process.env.EXPO_PUBLIC_AUTH_APPLE),
};

/** Real email one-time-code login (needs the Email provider on in Supabase). */
export const emailOtpEnabled = on(process.env.EXPO_PUBLIC_AUTH_EMAIL);

/** Whether a social provider is configured for the real OAuth flow. */
export function socialEnabled(p: SocialProvider): boolean {
  return providers[p];
}

/** True once at least one real login method is configured. */
export function anyProviderConfigured(): boolean {
  return emailOtpEnabled || Object.values(providers).some(Boolean);
}
