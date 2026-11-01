import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Tag } from '@/components/ui/tag';
import { AppText } from '@/components/ui/text';
import { Spacing, Type } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { INTEREST_POOL } from '@/data/mock';
import { useTheme } from '@/hooks/use-theme';
import { createProblem } from '@/services/data/experts';

const MAX_TITLE = 140;
const MAX_BODY = 800;

function one(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() ?? '';
}

function errorMessage(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  return 'Could not post that problem.';
}

export default function ComposeProblem() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ subject?: string }>();
  const preset = one(params.subject);
  const [subject, setSubject] = useState(preset || user?.interests[0] || INTEREST_POOL[0]);
  const [title, setTitle] = useState('');
  const [statement, setStatement] = useState('');
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choices = preset ? [preset] : INTEREST_POOL;

  const submit = async () => {
    if (!user || posting) return;
    setPosting(true);
    setError(null);
    try {
      await createProblem({ subject, title, statement, author: user });
      if (typeof router.canDismiss === 'function' && router.canDismiss()) router.dismiss();
      else router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPosting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Cancel">
          <Ionicons name="close" size={26} color={theme.text} />
        </Pressable>
        <AppText variant="headline">State a problem</AppText>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <AppText variant="footnote" tone="secondary">
            One specific decision. Experts in this subject can answer. The session after that is the paid part.
          </AppText>
          <View style={styles.tags}>
            {choices.map((label) => (
              <Tag key={label} label={label} selected={label === subject} onPress={preset ? undefined : () => setSubject(label)} />
            ))}
          </View>
          <TextInput
            value={title}
            onChangeText={(t) => setTitle(t.slice(0, MAX_TITLE))}
            placeholder="The decision, in one line"
            placeholderTextColor={theme.textTertiary}
            style={[styles.title, { color: theme.text }]}
            multiline
            autoFocus
          />
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <TextInput
            value={statement}
            onChangeText={(t) => setStatement(t.slice(0, MAX_BODY))}
            placeholder="What is true, what you have tried, and what you need to decide."
            placeholderTextColor={theme.textTertiary}
            style={[styles.body, { color: theme.text }]}
            multiline
          />
        </ScrollView>
        <View style={styles.footer}>
          {error ? (
            <AppText variant="footnote" tone="accent">
              {error}
            </AppText>
          ) : null}
          <Button
            label="Post problem"
            icon="send"
            loading={posting}
            disabled={title.trim().length < 8 || statement.trim().length < 20}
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: Spacing.sm },
  headerSpacer: { width: 26 },
  scroll: { gap: Spacing.md, paddingBottom: Spacing.xl },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  title: { fontSize: Type.title3.fontSize, fontWeight: '700', padding: 0 },
  divider: { height: StyleSheet.hairlineWidth },
  body: { minHeight: 160, fontSize: Type.body.fontSize, lineHeight: Type.body.lineHeight, padding: 0, textAlignVertical: 'top' },
  footer: { gap: Spacing.sm, paddingBottom: Spacing.md },
});
