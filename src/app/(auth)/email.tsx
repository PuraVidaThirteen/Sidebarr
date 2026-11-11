import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LegalBlurb } from '@/components/auth/legal-blurb';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { authIntent, emailAuthError, passwordAuthError } from '@/services/auth/account';
import { useTheme } from '@/hooks/use-theme';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function EmailAuth() {
  const theme = useTheme();
  const router = useRouter();
  const { mode: modeParam } = useLocalSearchParams<{ mode?: string }>();
  const mode = authIntent(modeParam);
  const signingUp = mode === 'signup';
  const { signInWithEmail, signInWithPassword, sendEmailCode, emailIsLive, pending } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const valid = useMemo(() => EMAIL_RE.test(email.trim()), [email]);
  const usingPassword = !signingUp && password.trim().length > 0;

  const submit = async () => {
    if (!valid || pending) return;
    setError(null);
    try {
      if (usingPassword) {
        await signInWithPassword(email.trim(), password);
        return;
      }
      if (emailIsLive) {
        await sendEmailCode(email.trim(), signingUp ? name : undefined, { create: signingUp });
        router.push({ pathname: '/(auth)/verify', params: { email: email.trim(), mode } });
      } else {
        await signInWithEmail(email.trim(), signingUp ? name : undefined);
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Something went wrong. Try again.';
      setError(usingPassword ? passwordAuthError(message) : emailAuthError(message, mode));
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={theme.text} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={12}>
        <View style={styles.content}>
          <AppText variant="title1" rounded>
            {signingUp ? 'Sign up with email' : 'Log in with email'}
          </AppText>
          <AppText variant="body" tone="secondary" style={styles.sub}>
            {signingUp
              ? "We'll email you a code, then walk you through a short setup."
              : 'Enter the password if this account has one. Otherwise we will email a code. New here? Go back and choose Get started.'}
          </AppText>

          <View style={styles.form}>
            {signingUp ? (
              <TextField
                label="Your name"
                icon="person-outline"
                placeholder="Alex Rivera"
                autoCapitalize="words"
                autoComplete="name"
                value={name}
                onChangeText={setName}
                returnKeyType="next"
              />
            ) : null}
            <TextField
              label="Email address"
              icon="mail-outline"
              placeholder="you@company.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              value={email}
              onChangeText={setEmail}
              returnKeyType="go"
              onSubmitEditing={submit}
            />
            {signingUp ? null : (
              <TextField
                label="Password"
                icon="lock-closed-outline"
                placeholder="Leave blank to get a code"
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="current-password"
                value={password}
                onChangeText={setPassword}
                returnKeyType="go"
                onSubmitEditing={submit}
              />
            )}
            {error ? (
              <AppText variant="footnote" tone="accent">
                {error}
              </AppText>
            ) : null}
          </View>
        </View>

        <View style={styles.footer}>
          <Button
            label={signingUp ? 'Create account' : usingPassword ? 'Log in' : 'Send login code'}
            icon="arrow-forward"
            loading={pending === 'email'}
            disabled={!valid}
            onPress={submit}
          />
          <LegalBlurb />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  flex: { flex: 1 },
  header: { height: 44, justifyContent: 'center' },
  content: { flex: 1, paddingTop: Spacing.xxl },
  sub: { marginTop: Spacing.sm, maxWidth: 340 },
  form: { marginTop: Spacing.huge, gap: Spacing.xl },
  footer: { paddingBottom: Spacing.lg, gap: Spacing.md },
});
