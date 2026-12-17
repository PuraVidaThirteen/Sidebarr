import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { OAuthWebViewHost } from '@/components/auth/oauth-webview';
import { emailOtpEnabled, socialEnabled } from '@/config/auth';
import { CURRENT_USER } from '@/data/mock';
import type { AuthProviderId, User } from '@/data/types';
import { mockSignIn } from '@/services/auth/mock';
import { deleteMyAccount } from '@/services/safety/moderation';
import {
  currentUser as currentSupabaseUser,
  onAuthChange,
  sendEmailCode as sendEmailCodeSvc,
  signInAnonymously as signInAnonymouslySvc,
  signInWithApple as signInWithAppleSvc,
  signInWithOAuth as signInWithOAuthSvc,
  signInWithPassword as signInWithPasswordSvc,
  signOutSupabase,
  updateProfile,
  verifyEmailCode as verifyEmailCodeSvc,
} from '@/services/auth/supabase-auth';
import { AuthCancelled } from '@/services/auth/types';
import { isSupabaseConfigured } from '@/services/supabase/client';

WebBrowser.maybeCompleteAuthSession();

const STORAGE_KEY = 'network.session.v1';

type SessionSource = 'live' | 'mock' | null;

type AuthState = {
  user: User | null;
  initializing: boolean;
  pending: AuthProviderId | null;
};

type AuthContextValue = AuthState & {
  /** True when email login uses real Supabase OTP (vs. the demo mock). */
  emailIsLive: boolean;
  signInWithProvider: (provider: Exclude<AuthProviderId, 'email'>) => Promise<void>;
  /** Mock email sign-in (used only when Supabase isn't configured). */
  signInWithEmail: (email: string, name?: string) => Promise<void>;
  /** Real email OTP: send a code, then verify it. create=false is log-in only. */
  sendEmailCode: (email: string, name?: string, opts?: { create?: boolean }) => Promise<void>;
  verifyEmailCode: (email: string, code: string) => Promise<void>;
  /** Email and password, for the removable App Review account. */
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  updateUser: (patch: Partial<User>) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [pending, setPending] = useState<AuthProviderId | null>(null);
  const source = useRef<SessionSource>(null);

  const persist = useCallback((next: User) => {
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  // Restore session from the local cache immediately so a returning user never
  // sees the welcome screen, then overlay a live Supabase session if one exists.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let cached: User | null = null;
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) cached = JSON.parse(raw) as User;
        // A demo profile saved by a build with no backend is not a real session.
        if (isSupabaseConfigured && cached?.id === CURRENT_USER.id) {
          cached = null;
          await AsyncStorage.removeItem(STORAGE_KEY);
        }
      } catch {
        // start without a cache
      }
      if (cancelled) return;

      if (cached) {
        setUser(cached);
        source.current = 'mock';
        setInitializing(false);
      }

      if (isSupabaseConfigured) {
        try {
          const live = await currentSupabaseUser();
          if (cancelled) return;
          if (live) {
            const next =
              cached?.id === live.id
                ? {
                    ...cached,
                    ...live,
                    location: live.location || cached.location,
                    interests: live.interests.length > 0 ? live.interests : cached.interests,
                    networkingFor: live.networkingFor?.length ? live.networkingFor : cached.networkingFor,
                    expertise: live.expertise?.length ? live.expertise : cached.expertise,
                    experience: live.experience?.length ? live.experience : cached.experience,
                    linkedinUrl: live.linkedinUrl || cached.linkedinUrl,
                  }
                : live;
            setUser(next);
            source.current = 'live';
            persist(next);
          }
        } catch {
          // keep the cached user if the network check fails
        }
      }

      if (!cancelled) setInitializing(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [persist]);

  // React to real sign-in/out. A missing profile is not a sign-out — only
  // SIGNED_OUT drops the session. INITIAL_SESSION with null can fire before
  // storage hydrates and must not send a signed-in user to welcome.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    return onAuthChange((live, event) => {
      if (live) {
        setUser(live);
        source.current = 'live';
        persist(live);
        return;
      }
      if (event === 'SIGNED_OUT') {
        setUser(null);
        source.current = null;
        AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
      }
    });
  }, [persist]);

  const persistMock = useCallback(async (next: User) => {
    setUser(next);
    source.current = 'mock';
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, []);

  const setLive = useCallback((u: User) => {
    setUser(u);
    source.current = 'live';
    persist(u);
  }, [persist]);

  const signInWithProvider = useCallback(
    async (provider: Exclude<AuthProviderId, 'email'>) => {
      setPending(provider);
      try {
        if (!isSupabaseConfigured) {
          if (__DEV__) return persistMock(await mockSignIn(provider));
          throw new Error("Sign-in isn't available right now. Try again in a moment.");
        }

        // Provider configured for real OAuth → go through Supabase (secrets stay
        // server-side). Apple uses the native flow; the rest use the web broker.
        if (socialEnabled(provider)) {
          const outcome = provider === 'apple' ? await signInWithAppleSvc() : await signInWithOAuthSvc(provider);
          if (outcome === 'signed-in') {
            const live = await currentSupabaseUser();
            if (!live) throw new Error("Signed in, but we couldn't load your profile. Try again.");
            setLive(live);
          }
          return;
        }

        // Dev only: unconfigured providers still get a real guest session.
        if (__DEV__) return setLive(await signInAnonymouslySvc());
        throw new Error(`${provider} sign-in isn't available yet.`);
      } catch (e) {
        if (e instanceof AuthCancelled) return;
        throw e;
      } finally {
        setPending(null);
      }
    },
    [persistMock, setLive],
  );

  const signInWithEmail = useCallback(
    async (email: string, name?: string) => {
      setPending('email');
      try {
        if (isSupabaseConfigured) {
          if (__DEV__) return setLive(await signInAnonymouslySvc({ name, email }));
          throw new Error('Use the emailed code to sign in.');
        }
        const overrides: Partial<User> = { email };
        const trimmed = name?.trim();
        if (trimmed) overrides.name = trimmed;
        await persistMock(await mockSignIn('email', overrides));
      } finally {
        setPending(null);
      }
    },
    [persistMock, setLive],
  );

  const sendEmailCode = useCallback(async (email: string, name?: string, opts?: { create?: boolean }) => {
    setPending('email');
    try {
      await sendEmailCodeSvc(email, name, opts);
    } finally {
      setPending(null);
    }
  }, []);

  const verifyEmailCode = useCallback(async (email: string, code: string) => {
    setPending('email');
    try {
      const live = await verifyEmailCodeSvc(email, code);
      setLive(live);
    } finally {
      setPending(null);
    }
  }, [setLive]);

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    setPending('email');
    try {
      const live = await signInWithPasswordSvc(email, password);
      setLive(live);
    } finally {
      setPending(null);
    }
  }, [setLive]);

  const signOut = useCallback(async () => {
    if (source.current === 'live') await signOutSupabase();
    setUser(null);
    source.current = null;
    await AsyncStorage.removeItem(STORAGE_KEY);
    router.replace('/(auth)/welcome');
  }, []);

  const deleteAccount = useCallback(async () => {
    await deleteMyAccount();
    if (source.current === 'live') await signOutSupabase().catch(() => {});
    setUser(null);
    source.current = null;
    await AsyncStorage.removeItem(STORAGE_KEY);
    router.replace('/(auth)/welcome');
  }, []);

  const updateUser = useCallback((patch: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      if (source.current === 'live') updateProfile(prev.id, patch).catch(() => {});
      persist(next);
      return next;
    });
  }, [persist]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      initializing,
      pending,
      emailIsLive: isSupabaseConfigured && emailOtpEnabled,
      signInWithProvider,
      signInWithEmail,
      sendEmailCode,
      verifyEmailCode,
      signInWithPassword,
      signOut,
      deleteAccount,
      updateUser,
    }),
    [user, initializing, pending, signInWithProvider, signInWithEmail, sendEmailCode, verifyEmailCode, signInWithPassword, signOut, deleteAccount, updateUser],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <OAuthWebViewHost />
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}
