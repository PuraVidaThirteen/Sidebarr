import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LogoMark } from '@/components/brand/logo';
import { ProviderButton } from '@/components/auth/provider-button';
import { LegalBlurb } from '@/components/auth/legal-blurb';
import { AppText } from '@/components/ui/text';
import { anyProviderConfigured } from '@/config/auth';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { authIntent } from '@/services/auth/account';
import { isSupabaseConfigured } from '@/services/supabase/client';
import { useScheme, useTheme } from '@/hooks/use-theme';

export default function SignIn() {
  const theme = useTheme();
  const scheme = useScheme();
  const router = useRouter();
  const { mode: modeParam } = useLocalSearchParams<{ mode?: string }>();
  const mode = authIntent(modeParam);
  const signingUp = mode === 'signup';
  const { signInWithProvider, pending } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const verb = signingUp ? 'Sign up' : 'Log in';

  const onProvider = (provider: Parameters<typeof signInWithProvider>[0]) => async () => {
    setError(null);
    try {
      await signInWithProvider(provider);
    } catch (e) {
      const message = e instanceof Error ? e.message.trim() : '';
      setError(message || "Couldn't sign in. Please try again in a moment.");
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.back} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={26} color={theme.text} />
        </Pressable>
      </View>

      <View style={styles.content}>
        <View style={styles.intro}>
          <LogoMark size={56} />
          <AppText variant="title1" style={styles.title} rounded>
            {signingUp ? 'Create your account' : 'Log in'}
          </AppText>
          <AppText variant="body" tone="secondary" style={styles.subtitle}>
            {signingUp
              ? 'New accounts go through a short setup so Sidebarr knows who to introduce you to.'
              : 'Welcome back. If you already have an account, we will take you straight in.'}
          </AppText>
        </View>

        <View style={styles.providers}>
          <ProviderButton
            label={`${verb} with Google`}
            icon="logo-google"
            accentColor="#EA4335"
            loading={pending === 'google'}
            disabled={!!pending}
            onPress={onProvider('google')}
          />
          <ProviderButton
            label={`${verb} with LinkedIn`}
            icon="logo-linkedin"
            accentColor="#0A66C2"
            loading={pending === 'linkedin'}
            disabled={!!pending}
            onPress={onProvider('linkedin')}
          />
          <ProviderButton
            label={`${verb} with GitHub`}
            icon="logo-github"
            accentColor={scheme === 'dark' ? '#FFFFFF' : '#181717'}
            loading={pending === 'github'}
            disabled={!!pending}
            onPress={onProvider('github')}
          />
          {Platform.OS !== 'android' ? (
            <ProviderButton
              label={`${verb} with Apple`}
              icon="logo-apple"
              variant="solid"
              loading={pending === 'apple'}
              disabled={!!pending}
              onPress={onProvider('apple')}
            />
          ) : null}

          <View style={styles.divider}>
            <View style={[styles.line, { backgroundColor: theme.border }]} />
            <AppText variant="caption" tone="tertiary">
              OR
            </AppText>
            <View style={[styles.line, { backgroundColor: theme.border }]} />
          </View>

          <ProviderButton
            label={`${verb} with email`}
            icon="mail-outline"
            variant="solid"
            accentColor={Brand.iris500}
            disabled={!!pending}
            onPress={() => router.push({ pathname: '/(auth)/email', params: { mode } })}
          />

          {error ? (
            <AppText variant="footnote" tone="accent" center style={styles.error}>
              {error}
            </AppText>
          ) : null}
        </View>
      </View>

      {__DEV__ && !anyProviderConfigured() ? (
        <View style={[styles.devHint, { backgroundColor: theme.surfaceSunken }]}>
          <Ionicons name="construct-outline" size={13} color={theme.textTertiary} />
          <AppText variant="caption" tone="tertiary">
            {isSupabaseConfigured
              ? 'Dev: any button creates a Supabase guest account'
              : 'Dev: no backend — using demo sign-in'}
          </AppText>
        </View>
      ) : null}

      <LegalBlurb />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  header: { height: 44, justifyContent: 'center' },
  back: { width: 40, height: 40, justifyContent: 'center' },
  content: { flex: 1, justifyContent: 'center', gap: Spacing.huge },
  intro: { alignItems: 'flex-start' },
  title: { marginTop: Spacing.lg },
  subtitle: { marginTop: Spacing.sm },
  providers: { gap: Spacing.md },
  divider: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.sm },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  error: { marginTop: Spacing.xs },
  devHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    marginBottom: Spacing.sm,
  },
});
