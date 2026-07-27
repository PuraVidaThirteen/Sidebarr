import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { useTheme } from '@/hooks/use-theme';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function EmailAuth() {
  const theme = useTheme();
  const router = useRouter();
  const { signInWithEmail, sendEmailCode, emailIsLive, pending } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const valid = useMemo(() => EMAIL_RE.test(email.trim()), [email]);

  const submit = async () => {
    if (!valid || pending) return;
    setError(null);
    try {
      if (emailIsLive) {
        // Real Supabase OTP: send a code, then collect it on the verify screen.
        await sendEmailCode(email.trim(), name);
        router.push({ pathname: '/(auth)/verify', params: { email: email.trim() } });
      } else {
        // Demo mode: sign in immediately.
        await signInWithEmail(email.trim(), name);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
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
            Continue with email
          </AppText>
          <AppText variant="body" tone="secondary" style={styles.sub}>
            {emailIsLive
              ? "We'll email you a 6-digit code to verify it's you — no password to remember."
              : "Tell us who you are and we'll set up your profile so you can start networking."}
          </AppText>

          <View style={styles.form}>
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
            {error ? (
              <AppText variant="footnote" tone="accent">
                {error}
              </AppText>
            ) : null}
          </View>
        </View>

        <View style={styles.footer}>
          <Button
            label={emailIsLive ? 'Send code' : 'Continue'}
            icon="arrow-forward"
            loading={pending === 'email'}
            disabled={!valid}
            onPress={submit}
          />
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
  footer: { paddingBottom: Spacing.lg },
});
