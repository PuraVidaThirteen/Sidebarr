import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing, Type } from '@/constants/theme';
import type { FeedComment, FeedPost } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { addComment, getPost, toggleVote } from '@/services/data/feed';
import { pluralize, timeAgo } from '@/utils/format';

export default function PostDetail() {
  const theme = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [post, setPost] = useState<FeedPost | null>(null);
  const [comments, setComments] = useState<FeedComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    let active = true;
    getPost(id)
      .then((r) => {
        if (!active || !r) return;
        setPost(r.post);
        setComments(r.comments);
      })
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id]);

  const vote = () => {
    if (!post) return;
    setPost({ ...post, voted: !post.voted, upvotes: post.upvotes + (post.voted ? -1 : 1) });
    toggleVote(post.id, post.voted).catch(() => {});
  };

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    try {
      const c = await addComment(id, body);
      if (c) {
        setComments((prev) => [...prev, c]);
        setPost((p) => (p ? { ...p, comments: p.comments + 1 } : p));
      }
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.primary} />
      </SafeAreaView>
    );
  }
  if (!post) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: theme.background }]}>
        <AppText variant="title3">Post not found</AppText>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <AppText variant="subhead" tone="primary">
            Go back
          </AppText>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={theme.text} />
        </Pressable>
        <AppText variant="headline" style={styles.flex}>
          Post
        </AppText>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
        <FlatList
          data={comments}
          keyExtractor={(c) => c.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View>
              <View style={styles.postRow}>
                <Pressable
                  onPress={vote}
                  hitSlop={8}
                  accessibilityLabel={post.voted ? 'Remove upvote' : 'Upvote'}
                  style={[styles.voteCol, { backgroundColor: post.voted ? theme.primarySoft : theme.surfaceSunken }]}>
                  <Ionicons name="arrow-up" size={20} color={post.voted ? theme.primary : theme.textSecondary} />
                  <AppText variant="footnote" color={post.voted ? theme.primary : theme.textSecondary} style={styles.voteCount}>
                    {post.upvotes}
                  </AppText>
                </Pressable>
                <View style={styles.flex}>
                  <AppText variant="title3" rounded>
                    {post.title}
                  </AppText>
                  {post.body ? (
                    <AppText variant="body" tone="secondary" style={styles.body}>
                      {post.body}
                    </AppText>
                  ) : null}
                  <AppText variant="caption" tone="tertiary" style={styles.author}>
                    {post.author.name} · {timeAgo(post.createdAt)}
                  </AppText>
                </View>
              </View>

              <View style={[styles.divider, { borderTopColor: theme.border }]}>
                <AppText variant="subhead" tone="secondary">
                  {pluralize(post.comments, 'comment')}
                </AppText>
              </View>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.commentRow}>
              <Avatar name={item.author.name} uri={item.author.avatar} size={30} />
              <View style={[styles.commentBubble, { backgroundColor: theme.surfaceSunken }]}>
                <View style={styles.commentHead}>
                  <AppText variant="footnote" style={styles.commentName}>
                    {item.author.name}
                  </AppText>
                  <AppText variant="caption" tone="tertiary">
                    {timeAgo(item.createdAt)}
                  </AppText>
                </View>
                <AppText variant="subhead">{item.body}</AppText>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <AppText variant="footnote" tone="tertiary" style={styles.noComments}>
              No comments yet — start the discussion.
            </AppText>
          }
        />

        <View style={[styles.inputRow, { borderTopColor: theme.border, backgroundColor: theme.background }]}>
          <View style={[styles.inputWrap, { backgroundColor: theme.surfaceSunken }]}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Add a comment…"
              placeholderTextColor={theme.textTertiary}
              style={[styles.input, { color: theme.text }]}
              multiline
            />
          </View>
          <Pressable
            onPress={send}
            disabled={!draft.trim()}
            accessibilityLabel="Send"
            style={[styles.sendBtn, { backgroundColor: theme.primary, opacity: draft.trim() ? 1 : 0.4 }]}>
            <Ionicons name="arrow-up" size={22} color={theme.onPrimary} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  list: { padding: Spacing.lg, gap: Spacing.md, flexGrow: 1 },
  postRow: { flexDirection: 'row', gap: Spacing.md },
  voteCol: {
    width: 46,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.sm,
    gap: 2,
    alignSelf: 'flex-start',
  },
  voteCount: { fontWeight: '700' },
  body: { marginTop: Spacing.sm },
  author: { marginTop: Spacing.md },
  divider: { marginTop: Spacing.lg, paddingTop: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  noComments: { paddingVertical: Spacing.lg },
  commentRow: { flexDirection: 'row', gap: Spacing.sm, alignItems: 'flex-start' },
  commentBubble: { flex: 1, padding: Spacing.md, borderRadius: Radius.lg, gap: 2 },
  commentHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  commentName: { fontWeight: '700' },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  inputWrap: {
    flex: 1,
    borderRadius: Radius.xl,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    justifyContent: 'center',
    minHeight: 44,
  },
  input: { fontSize: Type.body.fontSize, fontWeight: '500', padding: 0, maxHeight: 120 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
