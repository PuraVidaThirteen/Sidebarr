import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { polyfillWebCrypto } from '@/utils/web-crypto';

polyfillWebCrypto();


const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

// Skip client creation during Expo's web static pre-render (Node), where
// supabase-js touches `window`. The browser runtime and native both create it.
const isNodeSSR =
  typeof window === 'undefined' && typeof process !== 'undefined' && !!process.versions?.node;

/**
 * The Supabase client, or `null` when the app isn't configured for a backend
 * yet. Everything downstream checks this and falls back to mock data, so the
 * app runs identically with or without a project — add the two `EXPO_PUBLIC_*`
 * env vars and it goes live.
 */
export const supabase: SupabaseClient | null =
  url && anonKey && !isNodeSSR
    ? createClient(url, anonKey, {
        auth: {
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false, // native app, not a web redirect
          flowType: 'pkce', // secure OAuth (LinkedIn) redirect on mobile
        },
      })
    : null;

// No silent retries: offline, each query would spend ~7s retrying before the
// screen could say so. Screens offer their own "Try again". This version of
// supabase-js ignores a `db.retry` option, so set it on the query client.
if (supabase) (supabase as unknown as { rest: { retry?: boolean } }).rest.retry = false;

export const isSupabaseConfigured = supabase !== null;
