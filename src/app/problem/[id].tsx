import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tag } from '@/components/ui/tag';
import { AppText } from '@/components/ui/text';
import { MaxContentWidth, Radius, Spacing, Type } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import type { ExpertClaim, ExpertProblem, ExpertReply } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { SafetyButton } from '@/components/safety/report-block';
import {
  answerProblem,
  getExpertProblem,
  getMyClaim,
  listReplies,
  onExpertsChanged,
  snapshotFor,
} from '@/services/data/experts';
import { describeSessionGate } from '@/services/matching/expert-gate';
import { timeAgo } from '@/utils/format';

const MAX_BODY = 600;

function errorMessage(e: unknown, fallback: string): string {
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}

export default function ProblemDetail() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const problemId = Array.isArray(id) ? id[0] : id;

  const [problem, setProblem] = useState<ExpertProblem | null>(null);
  const [replies, setReplies] = useState<ExpertReply[]>([]);
  const [claim, setClaim] = useState<ExpertClaim | null>(null);
  const [loading, setLoading] = useState(!!problemId);
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!problemId) return Promise.resolve();
    return getExpertProblem(problemId)
      .then((row) => {
        setProblem(row);
        if (!row || !user) return;
        return Promise.all([listReplies(row.id), getMyClaim(user.id, row.subject)]).then(([voices, mine]) => {
          setReplies(voices);
          setClaim(mine);
        });
      })
      .finally(() => setLoading(false));
  }, [problemId, user]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  useEffect(() => onExpertsChanged(() => {
    load().catch(() => {});
  }), [load]);

  const submitAnswer = async () => {
    if (!user || !problem || posting) return;
    setPosting(true);
    setError(null);
    try {
      await answerProblem({ problemId: problem.id, user, body });
      setBody('');
    } catch (e) {
      setError(errorMessage(e, 'Could not post that answer.'));
    } finally {
      setPosting(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.primary} />
      </SafeAreaView>
    );
  }

  if (!problem || !user) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: theme.background }]}>
        <AppText variant="title3">Problem not found</AppText>
        <Button label="Go back" fullWidth={false} variant="secondary" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  const subjectNow = snapshotFor(problem.subject);
  const gate = describeSessionGate(subjectNow.expertCount, subjectNow.answerCount);
  const admitted = claim?.status === 'admitted';
  const already = replies.some((r) => r.expertId === user.id);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={theme.text} />
        </Pressable>
        <Tag label={problem.subject} tone="primary" />
        {problem.authorId === user.id ? (
          <View style={styles.headerSpacer} />
        ) : (
          <SafetyButton
            color={theme.textSecondary}
            target={{
              name: problem.authorName,
              userId: problem.authorId,
              targetType: 'problem',
              targetId: problem.id,
              onBlocked: () => router.back(),
            }}
          />
        )}
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={8}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <AppText variant="title2" rounded>
            {problem.title}
          </AppText>
          <AppText variant="footnote" tone="tertiary">
            {problem.authorName} · {timeAgo(problem.createdAt)}
          </AppText>
          <AppText variant="body" style={styles.statement}>
            {problem.statement}
          </AppText>

          <View style={[styles.gate, { backgroundColor: gate.open ? theme.primarySoft : theme.surfaceSunken }]}>
            <AppText variant="callout" color={gate.open ? theme.primary : theme.text}>
              {gate.title}
            </AppText>
            <AppText variant="footnote" tone="secondary">
              {gate.detail}
            </AppText>
          </View>

          <AppText variant="headline">Expert answers</AppText>
          {replies.length === 0 ? (
            <AppText variant="subhead" tone="secondary">
              No expert has answered yet.
            </AppText>
          ) : (
            replies.map((reply) => {
              const mine = reply.expertId === user.id;
              return (
                <Card key={reply.id} padded style={styles.reply}>
                  <View style={styles.who}>
                    <Avatar name={reply.name} uri={reply.avatar} size={40} />
                    <View style={styles.flex}>
                      <AppText variant="callout">{mine ? 'You' : reply.name}</AppText>
                      <AppText variant="caption" tone="tertiary" numberOfLines={1}>
                        Expert · {reply.headline}
                      </AppText>
                    </View>
                    {mine ? null : (
                      <SafetyButton
                        color={theme.textTertiary}
                        target={{
                          name: reply.name,
                          userId: reply.expertId,
                          targetType: 'problem',
                          targetId: reply.id,
                        }}
                      />
                    )}
                  </View>
                  <AppText variant="body">{reply.body}</AppText>
                </Card>
              );
            })
          )}

          {admitted && !already ? (
            <View style={styles.composer}>
              <AppText variant="headline">Your answer</AppText>
              <AppText variant="footnote" tone="secondary">
                A point of view and a diagnosis. The working session is the paid part.
              </AppText>
              <TextInput
                value={body}
                onChangeText={(t) => setBody(t.slice(0, MAX_BODY))}
                placeholder="What would you tell them to do?"
                placeholderTextColor={theme.textTertiary}
                multiline
                style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface }]}
              />
              <Button label="Post answer" icon="send" loading={posting} disabled={body.trim().length < 20} onPress={submitAnswer} />
            </View>
          ) : null}

          {error ? (
            <AppText variant="footnote" tone="accent">
              {error}
            </AppText>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md, padding: Spacing.xl },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.sm,
  },
  headerSpacer: { width: 26 },
  scroll: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.huge,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.md,
  },
  statement: { marginTop: Spacing.xs },
  gate: { borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.xs },
  reply: { gap: Spacing.md },
  who: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  confirm: { gap: Spacing.sm },
  composer: { gap: Spacing.sm, marginTop: Spacing.sm },
  input: {
    minHeight: 120,
    borderWidth: 1.5,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    fontSize: Type.body.fontSize,
    textAlignVertical: 'top',
  },
});
