import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Tag } from '@/components/ui/tag';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing, Type } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { INTEREST_POOL } from '@/data/mock';
import type { ExpertClaim } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { applyAsExpert, getMyClaim } from '@/services/data/experts';
import { profileCoversSubject } from '@/services/matching/expert-gate';

const MAX_CLAIM = 400;

function one(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() ?? '';
}

function errorMessage(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  return 'Could not submit that claim.';
}

export default function ExpertApply() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ subject?: string }>();
  const preset = one(params.subject);
  const [subject, setSubject] = useState(preset || user?.interests[0] || INTEREST_POOL[0]);
  const [claim, setClaim] = useState('');
  const [existing, setExisting] = useState<ExpertClaim | null>(null);
  const [result, setResult] = useState<ExpertClaim | null>(null);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    getMyClaim(user.id, subject).then(setExisting).catch(() => setExisting(null));
  }, [user, subject]);

  const covers = user ? profileCoversSubject(user, subject) : false;
  const shown = result ?? existing;

  const submit = async () => {
    if (!user || posting) return;
    setPosting(true);
    setError(null);
    try {
      const next = await applyAsExpert({ user, subject, claim });
      setResult(next);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPosting(false);
    }
  };

  const done = () => {
    if (typeof router.canDismiss === 'function' && router.canDismiss()) router.dismiss();
    else router.back();
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Cancel">
          <Ionicons name="close" size={26} color={theme.text} />
        </Pressable>
        <AppText variant="headline">Become an expert</AppText>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <AppText variant="footnote" tone="secondary">
            Admission is for one subject. If that subject is already on your profile, you are let in now. Otherwise the claim waits for review.
          </AppText>
          <View style={styles.tags}>
            {(preset ? [preset, ...INTEREST_POOL.filter((l) => l !== preset)] : INTEREST_POOL).map((label) => (
              <Tag
                key={label}
                label={label}
                selected={label === subject}
                onPress={() => {
                  setResult(null);
                  setSubject(label);
                }}
              />
            ))}
          </View>

          {shown ? (
            <View style={[styles.result, { backgroundColor: shown.status === 'admitted' ? theme.successSoft : theme.surfaceSunken }]}>
              <AppText variant="callout" color={shown.status === 'admitted' ? theme.success : theme.text}>
                {shown.status === 'admitted' ? `You are admitted in ${shown.subject}.` : `Your ${shown.subject} claim is in review.`}
              </AppText>
              <AppText variant="footnote" tone="secondary">
                {shown.status === 'admitted'
                  ? 'Open a problem in this subject and post one answer.'
                  : 'Your profile does not list this subject yet, so you cannot answer until the claim is accepted.'}
              </AppText>
              <Button label="Done" onPress={done} />
            </View>
          ) : (
            <>
              <AppText variant="footnote" color={covers ? theme.success : theme.textSecondary}>
                {covers
                  ? `${subject} is already on your profile. This claim admits you now.`
                  : `${subject} is not on your profile. This claim stays in review.`}
              </AppText>
              <TextInput
                value={claim}
                onChangeText={(t) => setClaim(t.slice(0, MAX_CLAIM))}
                placeholder="What have you actually done in this subject?"
                placeholderTextColor={theme.textTertiary}
                multiline
                style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface }]}
              />
            </>
          )}
        </ScrollView>
        {shown ? null : (
          <View style={styles.footer}>
            {error ? (
              <AppText variant="footnote" tone="accent">
                {error}
              </AppText>
            ) : null}
            <Button
              label={covers ? 'Admit me' : 'Submit for review'}
              icon="ribbon-outline"
              loading={posting}
              disabled={claim.trim().length < 20}
              onPress={submit}
            />
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: Spacing.sm },
  headerSpacer: { width: 26 },
  scroll: { gap: Spacing.md, paddingBottom: Spacing.xl },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  input: {
    minHeight: 140,
    borderWidth: 1.5,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    fontSize: Type.body.fontSize,
    textAlignVertical: 'top',
  },
  result: { borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.md },
  footer: { gap: Spacing.sm, paddingBottom: Spacing.md },
});
