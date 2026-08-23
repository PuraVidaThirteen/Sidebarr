import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing, Type } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { useTheme } from '@/hooks/use-theme';
import { createPost } from '@/services/data/feed';

const MAX_TITLE = 140;
const MAX_BODY = 2000;

function errorMessage(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  if (e && typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') {
    return (e as { message: string }).message;
  }
  return 'Could not publish that post. Try again.';
}

export default function ComposePost() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!title.trim() || posting) return;
    setPosting(true);
    setError(null);
    try {
      await createPost(title, body, user ? { id: user.id, name: user.name, avatar: user.avatar } : undefined);
      // Dismiss the compose modal so the feed (which refetches on focus) shows
      // the new post. `replace` from a modal often no-ops in expo-router.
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
        <AppText variant="headline">New post</AppText>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <TextInput
            value={title}
            onChangeText={(t) => setTitle(t.slice(0, MAX_TITLE))}
            placeholder="Title"
            placeholderTextColor={theme.textTertiary}
            style={[styles.title, { color: theme.text }]}
            multiline
            autoFocus
          />
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <TextInput
            value={body}
            onChangeText={(t) => setBody(t.slice(0, MAX_BODY))}
            placeholder="Share your thoughts, a question, or a tip… (text only)"
            placeholderTextColor={theme.textTertiary}
            style={[styles.body, { color: theme.text }]}
            multiline
          />
        </ScrollView>

        <View style={styles.footer}>
          {error ? (
            <AppText variant="footnote" tone="accent" style={styles.error}>
              {error}
            </AppText>
          ) : null}
          <Button label="Post to feed" icon="send" loading={posting} disabled={!title.trim()} onPress={submit} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  flex: { flex: 1 },
  header: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerSpacer: { width: 26 },
  scroll: { paddingTop: Spacing.lg, paddingBottom: Spacing.xxl, gap: Spacing.md },
  title: { fontSize: Type.title3.fontSize, lineHeight: Type.title3.lineHeight, fontWeight: '700', padding: 0 },
  divider: { height: StyleSheet.hairlineWidth },
  body: { fontSize: Type.body.fontSize, lineHeight: Type.body.lineHeight, fontWeight: '400', padding: 0, minHeight: 160, textAlignVertical: 'top' },
  footer: { paddingBottom: Spacing.lg, paddingTop: Spacing.sm, borderRadius: Radius.sm, gap: Spacing.sm },
  error: { paddingBottom: Spacing.xs },
});
