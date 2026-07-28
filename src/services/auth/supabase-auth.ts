import type { User as SupabaseUser } from '@supabase/supabase-js';
import { makeRedirectUri } from 'expo-auth-session';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { DEFAULT_NOTIF_PREFS, type NotifPrefs, type User } from '@/data/types';
import { supabase } from '@/services/supabase/client';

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
  discoverable?: boolean | null;
  notif_prefs?: Partial<NotifPrefs> | null;
};

function rowToUser(row: ProfileRow, authUser?: SupabaseUser | null): User {
  return {
    id: row.id,
    name: row.name?.trim() || 'New member',
    headline: row.headline?.trim() || 'New to Network',
    company: row.company ?? undefined,
    location: row.location ?? undefined,
    avatar: row.avatar_url,
    email: row.email ?? authUser?.email ?? '',
    provider: 'email',
    interests: row.interests ?? [],
    networkingFor: row.open_to ?? [],
    discoverable: row.discoverable ?? true,
    notifPrefs: { ...DEFAULT_NOTIF_PREFS, ...(row.notif_prefs ?? {}) },
  };
}

/** The profile for a user id, or null if the row isn't there yet. */
export async function fetchProfile(userId: string, authUser?: SupabaseUser | null): Promise<User | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error || !data) return null;
  return rowToUser(data as ProfileRow, authUser);
}

/** The current signed-in Network user from the persisted Supabase session. */
export async function currentUser(): Promise<User | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const authUser = data.session?.user;
  if (!authUser) return null;
  return fetchProfile(authUser.id, authUser);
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
      headline: 'New to Network',
      email: seed?.email?.trim() ?? '',
      avatar: null,
      provider: 'email',
      interests: [],
    }
  );
}

/** Send a 6-digit login code to an email (creates the account if new). */
export async function sendEmailCode(email: string, name?: string): Promise<void> {
  if (!supabase) throw new Error('Supabase not configured');
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, data: name?.trim() ? { name: name.trim() } : undefined },
  });
  if (error) throw error;
}

/** Verify the emailed code; resolves to the signed-in user. */
export async function verifyEmailCode(email: string, token: string): Promise<User> {
  if (!supabase) throw new Error('Supabase not configured');
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
  const authUser = data.user;
  if (!authUser) throw new Error('Verification did not return a user');
  // The signup trigger creates the profile; fetch it (retry briefly in case of lag).
  for (let i = 0; i < 3; i++) {
    const user = await fetchProfile(authUser.id, authUser);
    if (user) return user;
    await new Promise((r) => setTimeout(r, 400));
  }
  // Fallback: construct a minimal user so onboarding can proceed.
  return {
    id: authUser.id,
    name: authUser.email?.split('@')[0] ?? 'New member',
    headline: 'New to Network',
    email: authUser.email ?? '',
    avatar: null,
    provider: 'email',
    interests: [],
  };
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
  if (patch.networkingFor !== undefined) row.open_to = patch.networkingFor;
  if (patch.avatar !== undefined) row.avatar_url = patch.avatar;
  if (patch.email !== undefined) row.email = patch.email;
  if (patch.discoverable !== undefined) row.discoverable = patch.discoverable;
  if (patch.notifPrefs !== undefined) row.notif_prefs = patch.notifPrefs;
  if (Object.keys(row).length === 0) return;
  row.updated_at = new Date().toISOString();
  const { error } = await supabase.from('profiles').update(row).eq('id', userId);
  if (error) throw error;
}

/**
 * Real "Sign in with LinkedIn" via Supabase's `linkedin_oidc` provider (PKCE).
 * Opens the LinkedIn consent page in a browser, then exchanges the returned
 * code for a session. Requires the provider enabled in the Supabase dashboard
 * and a native/dev build (Expo Go can't register the custom redirect scheme).
 * Resolves 'signed-in' on success or 'cancelled' if the user backs out.
 */
export async function signInWithLinkedIn(): Promise<'signed-in' | 'cancelled'> {
  if (!supabase) throw new Error('Supabase not configured');
  const redirectTo = makeRedirectUri({ scheme: 'network', path: 'auth-callback' });

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'linkedin_oidc',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  if (!data?.url) throw new Error('LinkedIn sign-in did not return an authorization URL');

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success' || !result.url) return 'cancelled';

  const { queryParams } = Linking.parse(result.url);
  const code = typeof queryParams?.code === 'string' ? queryParams.code : undefined;
  if (!code) throw new Error('No authorization code in the LinkedIn callback');

  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
  return 'signed-in';
}

export async function signOutSupabase(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

/** Subscribe to sign-in/sign-out; returns an unsubscribe function. */
export function onAuthChange(handler: (user: User | null) => void): () => void {
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange(async (_event, session) => {
    if (!session?.user) {
      handler(null);
      return;
    }
    handler(await fetchProfile(session.user.id, session.user));
  });
  return () => data.subscription.unsubscribe();
}
