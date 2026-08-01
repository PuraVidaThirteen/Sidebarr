import AsyncStorage from '@react-native-async-storage/async-storage';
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

import { emailOtpEnabled, socialEnabled } from '@/config/auth';
import type { AuthProviderId, User } from '@/data/types';
import { mockSignIn } from '@/services/auth/mock';
import {
  currentUser as currentSupabaseUser,
  onAuthChange,
  sendEmailCode as sendEmailCodeSvc,
  signInAnonymously as signInAnonymouslySvc,
  signInWithApple as signInWithAppleSvc,
  signInWithOAuth as signInWithOAuthSvc,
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
  /** Real email OTP: send a code, then verify it. */
  sendEmailCode: (email: string, name?: string) => Promise<void>;
  verifyEmailCode: (email: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateUser: (patch: Partial<User>) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [pending, setPending] = useState<AuthProviderId | null>(null);
  const source = useRef<SessionSource>(null);

  // Restore session: mock (AsyncStorage) first, then a real Supabase session
  // takes precedence if one exists.
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          setUser(JSON.parse(raw) as User);
          source.current = 'mock';
        }
        if (isSupabaseConfigured) {
          const live = await currentSupabaseUser();
          if (live) {
            setUser(live);
            source.current = 'live';
          }
        }
      } catch {
        // start signed out
      } finally {
        setInitializing(false);
      }
    })();
  }, []);

  // React to real sign-in/out. Never clobber a mock session on a null event.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    return onAuthChange((live) => {
      if (live) {
        setUser(live);
        source.current = 'live';
      } else if (source.current === 'live') {
        setUser(null);
        source.current = null;
      }
    });
  }, []);

  const persistMock = useCallback(async (next: User) => {
    setUser(next);
    source.current = 'mock';
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, []);

  const setLive = useCallback((u: User) => {
    setUser(u);
    source.current = 'live';
  }, []);

  const signInWithProvider = useCallback(
    async (provider: Exclude<AuthProviderId, 'email'>) => {
      setPending(provider);
      try {
        // No backend configured → demo mock session so the app still works.
        if (!isSupabaseConfigured) return persistMock(await mockSignIn(provider));

        // Provider configured for real OAuth → go through Supabase (secrets stay
        // server-side). Apple uses the native flow; the rest use the web broker.
        if (socialEnabled(provider)) {
          const outcome = provider === 'apple' ? await signInWithAppleSvc() : await signInWithOAuthSvc(provider);
          if (outcome === 'signed-in') {
            const live = await currentSupabaseUser();
            if (live) setLive(live);
          }
          return;
        }

        // Not configured yet → a real guest session so the app stays usable.
        return setLive(await signInAnonymouslySvc());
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
        // Supabase present → real guest session seeded with the typed name/email;
        // otherwise the demo mock.
        if (isSupabaseConfigured) {
          return setLive(await signInAnonymouslySvc({ name, email }));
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

  const sendEmailCode = useCallback(async (email: string, name?: string) => {
    setPending('email');
    try {
      await sendEmailCodeSvc(email, name);
    } finally {
      setPending(null);
    }
  }, []);

  const verifyEmailCode = useCallback(async (email: string, code: string) => {
    setPending('email');
    try {
      const live = await verifyEmailCodeSvc(email, code);
      setUser(live);
      source.current = 'live';
    } finally {
      setPending(null);
    }
  }, []);

  const signOut = useCallback(async () => {
    if (source.current === 'live') await signOutSupabase();
    setUser(null);
    source.current = null;
    await AsyncStorage.removeItem(STORAGE_KEY);
  }, []);

  const updateUser = useCallback((patch: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      if (source.current === 'live') updateProfile(prev.id, patch).catch(() => {});
      else AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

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
      signOut,
      updateUser,
    }),
    [user, initializing, pending, signInWithProvider, signInWithEmail, sendEmailCode, verifyEmailCode, signOut, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}
