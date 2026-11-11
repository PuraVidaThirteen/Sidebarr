import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { authIntent } from '@/services/auth/account';
import { useTheme } from '@/hooks/use-theme';

export default function VerifyEmail() {
  const theme = useTheme();
  const router = useRouter();
  const { email, mode: modeParam } = useLocalSearchParams<{ email: string; mode?: string }>();
  const mode = authIntent(modeParam);
  const { verifyEmailCode, sendEmailCode, pending } = useAuth();

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  const valid = code.trim().length >= 6;

  const submit = async () => {
    if (!valid || pending) return;
    setError(null);
    try {
      await verifyEmailCode(email, code.trim());
      // On success the auth guard routes to onboarding / the app.
    } catch {
      setError('That code didn’t work. Check it and try again.');
    }
  };

  const resend = async () => {
    if (pending) return;
    setError(null);
    try {
      await sendEmailCode(email, undefined, { create: mode === 'signup' });
      setResent(true);
    } catch {
      setError('Could not resend the code. Try again in a moment.');
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={theme.text} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={12}>
        <View style={styles.content}>
          <AppText variant="title1" rounded>
            Enter your code
          </AppText>
          <AppText variant="body" tone="secondary" style={styles.sub}>
            We sent a 6-digit code to{' '}
            <AppText variant="body" tone="default">
              {email}
            </AppText>
            . {mode === 'signup' ? 'Enter it to create your account.' : 'Enter it to log in.'}
          </AppText>

          <View style={styles.form}>
            <TextField
              label="Verification code"
              icon="keypad-outline"
              placeholder="123456"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
              value={code}
              onChangeText={(t) => setCode(t.replace(/[^0-9]/g, ''))}
              returnKeyType="go"
              onSubmitEditing={submit}
            />
            {error ? (
              <AppText variant="footnote" tone="accent">
                {error}
              </AppText>
            ) : null}

            <Pressable onPress={resend} hitSlop={8} disabled={!!pending} style={styles.resend}>
              <AppText variant="subhead" tone={resent ? 'secondary' : 'primary'}>
                {resent ? 'Code re-sent' : "Didn't get it? Resend code"}
              </AppText>
            </Pressable>
          </View>
        </View>

        <View style={styles.footer}>
          <Button label="Verify & continue" icon="arrow-forward" loading={pending === 'email'} disabled={!valid} onPress={submit} />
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
  sub: { marginTop: Spacing.sm, maxWidth: 360 },
  form: { marginTop: Spacing.huge, gap: Spacing.lg },
  resend: { alignSelf: 'flex-start', paddingVertical: Spacing.xs },
  footer: { paddingBottom: Spacing.lg },
});
