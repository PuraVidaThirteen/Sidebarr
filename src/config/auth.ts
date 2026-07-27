import { Platform } from 'react-native';

/**
 * OAuth configuration for Network.
 *
 * All values come from `EXPO_PUBLIC_*` env vars (see `.env.example`), which Expo
 * inlines into the client bundle at build time. Only *public* identifiers live
 * here — client IDs and the backend URL. Client **secrets** must never ship in
 * the app; GitHub/LinkedIn/email therefore exchange through the backend.
 *
 * Until a value is set, `providerConfigured()` returns false for that provider
 * and the auth layer falls back to the mock session, so the app stays runnable.
 */
const env = process.env;

export const authConfig = {
  /** Base URL of the Network auth backend (token exchange, email OTP). */
  backendUrl: env.EXPO_PUBLIC_AUTH_API_URL ?? '',

  google: {
    iosClientId: env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '',
    androidClientId: env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? '',
    webClientId: env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '',
  },
  github: {
    clientId: env.EXPO_PUBLIC_GITHUB_CLIENT_ID ?? '',
  },
  linkedin: {
    clientId: env.EXPO_PUBLIC_LINKEDIN_CLIENT_ID ?? '',
  },
} as const;

/**
 * Real "Sign in with LinkedIn" via Supabase's linkedin_oidc provider. Off by
 * default (guest fallback); enable once the provider is configured in Supabase
 * and you're running a dev build (see supabase/functions or README for setup).
 */
export const linkedinOAuthEnabled = process.env.EXPO_PUBLIC_LINKEDIN_OAUTH === 'true';

export type ConfigurableProvider = 'google' | 'github' | 'linkedin' | 'email';

/** The Google client id relevant to the current platform. */
export function googleClientId(): string {
  const { iosClientId, androidClientId, webClientId } = authConfig.google;
  const native = Platform.select({ ios: iosClientId, android: androidClientId, default: '' }) ?? '';
  return native || webClientId;
}

/**
 * Whether a provider has enough config to attempt the real flow.
 * Apple isn't listed here — its availability is a runtime check on iOS
 * (`AppleAuthentication.isAvailableAsync`) rather than a config value.
 */
export function providerConfigured(provider: ConfigurableProvider): boolean {
  switch (provider) {
    case 'google':
      return !!googleClientId();
    case 'github':
      return !!authConfig.github.clientId && !!authConfig.backendUrl;
    case 'linkedin':
      return !!authConfig.linkedin.clientId && !!authConfig.backendUrl;
    case 'email':
      return !!authConfig.backendUrl;
  }
}

/** True when nothing is configured yet — used to show a dev hint in the UI. */
export function anyProviderConfigured(): boolean {
  return (
    providerConfigured('google') ||
    providerConfigured('github') ||
    providerConfigured('linkedin') ||
    providerConfigured('email')
  );
}
