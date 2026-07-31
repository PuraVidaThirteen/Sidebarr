import { Ionicons } from '@expo/vector-icons';
import { type Href, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { createPost } from '@/services/data/feed';

const MAX_TITLE = 140;
const MAX_BODY = 2000;

export default function ComposePost() {
  const theme = useTheme();
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);

  const submit = async () => {
    if (!title.trim() || posting) return;
    setPosting(true);
    try {
      const post = await createPost(title, body);
      router.replace(`/post/${post.id}` as Href);
    } catch {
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

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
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
  footer: { paddingBottom: Spacing.lg, paddingTop: Spacing.sm, borderRadius: Radius.sm },
});
