import type { User as SupabaseUser } from '@supabase/supabase-js';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

import { DEFAULT_NOTIF_PREFS, type AuthProviderId, type NotifPrefs, type User } from '@/data/types';
import { isPlaceholderName, needsSetup, sessionProvider } from '@/services/auth/account';
import { normalizeExperience, normalizeExpertise } from '@/services/profile/outline';
import { promptOAuth } from '@/services/auth/oauth-prompt';
import { supabase } from '@/services/supabase/client';

function providerFromAuthUser(authUser?: SupabaseUser | null): AuthProviderId {
  if (!authUser) return 'email';
  return sessionProvider(authUser.app_metadata?.provider as string | undefined, authUser.identities);
}

type ProfileRow = {
  id: string;
  name: string | null;
  headline: string | null;
  company: string | null;
  location: string | null;
  avatar_url: string | null;
  email: string | null;
  interests: string[] | null;
  open_to?: string[] | null;
  expertise?: string[] | null;
  experience?: unknown;
  linkedin_url?: string | null;
  discoverable?: boolean | null;
  notif_prefs?: Partial<NotifPrefs> | null;
  event_radius?: number | null;
  onboarded_at?: string | null;
  provider?: string | null;
};

function rowToUser(row: ProfileRow, authUser?: SupabaseUser | null): User {
  return {
    id: row.id,
    name: row.name?.trim() || 'New member',
    headline: row.headline?.trim() || 'New to Sidebarr',
    company: row.company ?? undefined,
    location: row.location ?? undefined,
    avatar: row.avatar_url,
    email: row.email ?? authUser?.email ?? '',
    provider: providerFromAuthUser(authUser),
    interests: row.interests ?? [],
    expertise: normalizeExpertise(row.expertise),
    experience: normalizeExperience(row.experience),
    linkedinUrl: row.linkedin_url ?? null,
    networkingFor: row.open_to ?? [],
    discoverable: row.discoverable ?? true,
    notifPrefs: { ...DEFAULT_NOTIF_PREFS, ...(row.notif_prefs ?? {}) },
    eventRadius: row.event_radius ?? 30,
    onboardedAt: row.onboarded_at ?? null,
    setupRequired: needsSetup(row.onboarded_at, authUser?.created_at, authUser?.last_sign_in_at),
  };
}

/** Enough of a User to keep the session when the profile row hasn't loaded. */
function userFromAuthUser(authUser: SupabaseUser): User {
  const meta = (authUser.user_metadata ?? {}) as Record<string, string | undefined>;
  return {
    id: authUser.id,
    name: meta.full_name?.trim() || meta.name?.trim() || authUser.email?.split('@')[0] || 'New member',
    headline: 'New to Sidebarr',
    email: authUser.email ?? meta.email ?? '',
    avatar: meta.avatar_url || meta.picture || null,
    provider: providerFromAuthUser(authUser),
    interests: [],
    expertise: [],
    experience: [],
    linkedinUrl: null,
    onboardedAt: null,
    setupRequired: needsSetup(null, authUser.created_at, authUser.last_sign_in_at),
  };
}

/** The profile for a user id, or null if the row isn't there yet. */
export async function fetchProfile(userId: string, authUser?: SupabaseUser | null): Promise<User | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error || !data) return null;
  let user = rowToUser(data as ProfileRow, authUser);

  // Pull the basics (name, avatar, email) from the OAuth identity the first time
  // we see them, so a social sign-in seeds a real profile automatically.
  const meta = (authUser?.user_metadata ?? {}) as Record<string, string | undefined>;
  const metaAvatar = meta.avatar_url || meta.picture;
  const metaName = meta.full_name || meta.name;
  const patch: Partial<User> = {};
  if (!user.avatar && metaAvatar) patch.avatar = metaAvatar;
  if (isPlaceholderName(user.name, user.email || authUser?.email) && metaName) patch.name = metaName;
  if (!user.email && authUser?.email) patch.email = authUser.email;
  if (user.provider && (data as ProfileRow).provider !== user.provider) patch.provider = user.provider;
  if (Object.keys(patch).length > 0) {
    updateProfile(userId, patch).catch(() => {});
    user = { ...user, ...patch };
  }
  return user;
}

/** The current signed-in Sidebarr user from the persisted Supabase session. */
export async function currentUser(): Promise<User | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const authUser = data.session?.user;
  if (!authUser) return null;
  return (await fetchProfile(authUser.id, authUser)) ?? userFromAuthUser(authUser);
}

/**
 * Guest sign-in via Supabase Anonymous auth — a real session (real auth.uid())
 * with no email/OTP/SMTP. Optionally seeds the new profile with a name/email the
 * user typed, so their guest account isn't blank. Upgradable to a real identity
 * later (link email / OAuth).
 */
export async function signInAnonymously(seed?: { name?: string; email?: string }): Promise<User> {
  if (!supabase) throw new Error('Supabase not configured');
  const { data, error } = await supabase.auth.signInAnonymously({
    options: seed?.name?.trim() ? { data: { name: seed.name.trim() } } : undefined,
  });
  if (error) throw error;
  const authUser = data.user;
  if (!authUser) throw new Error('Anonymous sign-in returned no user');

  // Wait for the signup trigger to create the profile row.
  let user: User | null = null;
  for (let i = 0; i < 3; i++) {
    user = await fetchProfile(authUser.id, authUser);
    if (user) break;
    await new Promise((r) => setTimeout(r, 400));
  }

  // Best-effort: save the typed name/email onto the profile (ignore conflicts).
  const patch: Partial<User> = {};
  if (seed?.name?.trim()) patch.name = seed.name.trim();
  if (seed?.email?.trim()) patch.email = seed.email.trim();
  if (user && Object.keys(patch).length) {
    try {
      await updateProfile(user.id, patch);
      user = { ...user, ...patch };
    } catch {
      // e.g. duplicate email — keep the session, skip the optional field.
    }
  }

  return (
    user ?? {
      id: authUser.id,
      name: seed?.name?.trim() || 'New member',
      headline: 'New to Sidebarr',
      email: seed?.email?.trim() ?? '',
      avatar: null,
      provider: 'email',
      interests: [],
      onboardedAt: null,
      setupRequired: needsSetup(null, authUser.created_at, authUser.last_sign_in_at),
    }
  );
}

/**
 * Send a 6-digit code. Sign-up creates the account. Log-in refuses an email
 * that does not already have one.
 */
export async function sendEmailCode(email: string, name?: string, opts?: { create?: boolean }): Promise<void> {
  if (!supabase) throw new Error('Supabase not configured');
  const create = opts?.create !== false;
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: create, data: create && name?.trim() ? { name: name.trim() } : undefined },
  });
  if (error) throw error;
}

async function resolveSignedInUser(authUser: SupabaseUser): Promise<User> {
  for (let i = 0; i < 3; i++) {
    const user = await fetchProfile(authUser.id, authUser);
    if (user) return user;
    await new Promise((r) => setTimeout(r, 400));
  }
  return userFromAuthUser(authUser);
}

/** Verify the emailed code; resolves to the signed-in user. */
export async function verifyEmailCode(email: string, token: string): Promise<User> {
  if (!supabase) throw new Error('Supabase not configured');
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
  const authUser = data.user;
  if (!authUser) throw new Error('Verification did not return a user');
  return resolveSignedInUser(authUser);
}

/** Email and password. Used by the removable App Review account. */
export async function signInWithPassword(email: string, password: string): Promise<User> {
  if (!supabase) throw new Error('Supabase not configured');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  const authUser = data.user;
  if (!authUser) throw new Error('Sign-in did not return a user');
  return resolveSignedInUser(authUser);
}

/** Persist profile edits (e.g. onboarding interests) to the DB. */
export async function updateProfile(userId: string, patch: Partial<User>): Promise<void> {
  if (!supabase) return;
  const row: Record<string, unknown> = {};
  if (patch.name !== undefined) row.name = patch.name;
  if (patch.headline !== undefined) row.headline = patch.headline;
  if (patch.company !== undefined) row.company = patch.company;
  if (patch.location !== undefined) row.location = patch.location;
  if (patch.interests !== undefined) row.interests = patch.interests;
  if (patch.expertise !== undefined) row.expertise = patch.expertise;
  if (patch.experience !== undefined) row.experience = patch.experience;
  if (patch.linkedinUrl !== undefined) row.linkedin_url = patch.linkedinUrl;
  if (patch.networkingFor !== undefined) row.open_to = patch.networkingFor;
  if (patch.avatar !== undefined) row.avatar_url = patch.avatar;
  if (patch.email !== undefined) row.email = patch.email;
  if (patch.discoverable !== undefined) row.discoverable = patch.discoverable;
  if (patch.notifPrefs !== undefined) row.notif_prefs = patch.notifPrefs;
  if (patch.eventRadius !== undefined) row.event_radius = patch.eventRadius;
  if (patch.onboardedAt !== undefined) row.onboarded_at = patch.onboardedAt;
  if (patch.provider !== undefined) row.provider = patch.provider;
  if (Object.keys(row).length === 0) return;
  row.updated_at = new Date().toISOString();
  const { error } = await supabase.from('profiles').update(row).eq('id', userId);
  const radiusMissing =
    !!error &&
    row.event_radius !== undefined &&
    /event_radius/i.test(error.message) &&
    /column|schema cache/i.test(error.message);
  if (radiusMissing) {
    delete row.event_radius;
    const retry = await supabase.from('profiles').update(row).eq('id', userId);
    if (retry.error) throw retry.error;
    return;
  }
  if (error) throw error;
}

// Supabase provider names + the scopes we request (to get email + basic profile).
const PROVIDER_MAP = { google: 'google', github: 'github', linkedin: 'linkedin_oidc' } as const;
const PROVIDER_SCOPES = {
  google: 'openid email profile',
  github: 'read:user user:email',
  linkedin: 'openid profile email',
} as const;

const NATIVE_OAUTH_REDIRECT = 'gather://auth-callback';
const LOCALHOST_REDIRECT_HINT =
  'Google sign-in bounced to localhost (the Alix page). In Supabase → Authentication → URL Configuration, set Site URL to gather://auth-callback and add gather://** plus exp://** under Redirect URLs.';

function oauthRedirectTo() {
  // The desktop site comes back to this browser. The phone keeps gather://.
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/auth-callback`;
  }
  // Expo Go cannot claim the gather:// scheme — use the Metro deep link so the
  // browser can return. That URL must also be in the Supabase allow list.
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    return Linking.createURL('auth-callback');
  }
  return NATIVE_OAUTH_REDIRECT;
}

function isLocalhostUrl(value: string) {
  try {
    const host = new URL(value).hostname;
    return host === 'localhost' || host === '127.0.0.1';
  } catch {
    return /localhost|127\.0\.0\.1/.test(value);
  }
}

function authCodeFromUrl(url: string) {
  const { queryParams } = Linking.parse(url);
  if (typeof queryParams?.code === 'string' && queryParams.code) return queryParams.code;
  try {
    const parsed = new URL(url.replace('#', '?'));
    const code = parsed.searchParams.get('code');
    if (code) return code;
  } catch {
    const match = url.match(/[?&#]code=([^&]+)/);
    if (match?.[1]) return decodeURIComponent(match[1]);
  }
  return undefined;
}

/**
 * Real social sign-in via Supabase's OAuth broker (PKCE). Opens the provider's
 * consent page, then exchanges the returned code for a session. The provider's
 * client id/secret live in the Supabase dashboard — never in the app. Requires
 * a native/dev build (Expo Go can't register the custom redirect scheme).
 * Resolves 'signed-in' on success or 'cancelled' if the user backs out.
 */
export async function signInWithOAuth(provider: 'google' | 'github' | 'linkedin'): Promise<'signed-in' | 'cancelled'> {
  if (!supabase) throw new Error('Supabase not configured');
  const redirectTo = oauthRedirectTo();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: PROVIDER_MAP[provider],
    options: { redirectTo, skipBrowserRedirect: true, scopes: PROVIDER_SCOPES[provider] },
  });
  if (error) throw error;
  if (!data?.url) throw new Error(`${provider} sign-in did not return an authorization URL`);
  if (isLocalhostUrl(data.url)) throw new Error(LOCALHOST_REDIRECT_HINT);

  const result = await promptOAuth(data.url);
  if (result.type !== 'success' || !result.url) return 'cancelled';

  const code = authCodeFromUrl(result.url);
  if (!code) throw new Error('No authorization code in the callback');

  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
  return 'signed-in';
}

/**
 * Native "Sign in with Apple" → Supabase. Uses the device's Apple flow and
 * hands the identity token to Supabase (no web redirect). Apple only returns the
 * name on the first authorization, so we persist it. Requires the Apple provider
 * configured in Supabase and a dev/native build.
 */
export async function signInWithApple(): Promise<'signed-in' | 'cancelled'> {
  if (!supabase) throw new Error('Supabase not configured');
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    if (!credential.identityToken) return 'cancelled';

    const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken });
    if (error) throw error;

    const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ');
    if (name) {
      const u = await currentUser();
      if (u) await updateProfile(u.id, { name }).catch(() => {});
    }
    return 'signed-in';
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return 'cancelled';
    throw e;
  }
}

export async function signOutSupabase(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

/** Subscribe to sign-in/sign-out; returns an unsubscribe function. */
export function onAuthChange(handler: (user: User | null, event: string) => void): () => void {
  if (!supabase) return () => {};
  // Never `await` inside this callback — supabase-js holds an auth lock while it
  // runs, and an async body deadlocks getSession() on startup.
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (!session?.user) {
      handler(null, event);
      return;
    }
    const authUser = session.user;
    void fetchProfile(authUser.id, authUser).then((profile) => {
      handler(profile ?? userFromAuthUser(authUser), event);
    });
  });
  return () => data.subscription.unsubscribe();
}
