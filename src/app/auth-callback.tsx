import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { useAuth } from '@/context/auth';
import { supabase } from '@/services/supabase/client';

/** Completes PKCE when iOS opens the app via gather://auth-callback?code=… */
export default function AuthCallback() {
  const { user } = useAuth();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [exchanged, setExchanged] = useState(false);
  const done = !code || !supabase || exchanged;

  useEffect(() => {
    if (!code || !supabase) return;
    let cancelled = false;
    supabase.auth.exchangeCodeForSession(code).finally(() => {
      if (!cancelled) setExchanged(true);
    });
    return () => {
      cancelled = true;
    };
  }, [code]);

  if (!done) return null;
  return <Redirect href={user ? '/(app)/discover' : '/(auth)/welcome'} />;
}
