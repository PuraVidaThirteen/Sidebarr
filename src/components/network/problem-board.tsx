import { Ionicons } from '@expo/vector-icons';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { AppText } from '@/components/ui/text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import type { ExpertClaim, ExpertProblem, ExpertReply, User } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import {
  getMyClaim,
  listProblems,
  listReplies,
  listSubjectSnapshots,
  onExpertsChanged,
  type SubjectSnapshot,
} from '@/services/data/experts';
import { sharesFocus } from '@/services/matching/event-focus';
import { describeSessionGate } from '@/services/matching/expert-gate';
import { timeAgo } from '@/utils/format';

import { ProblemSubjects } from './problem-subjects';

function replyLine(replies: ExpertReply[]): string {
  if (replies.length === 0) return 'Waiting on an expert';
  const names = replies.map((r) => r.name.split(' ')[0]);
  if (names.length === 1) return `${names[0]} answered`;
  if (names.length === 2) return `${names[0]} and ${names[1]} answered`;
  return `${names[0]}, ${names[1]} +${names.length - 2} answered`;
}

/**
 * Problems inside one subject, closest to the viewer first.
 * Company and city constellations have no subject, so they point at the
 * subjects that do.
 */
export function ProblemBoard({
  subject,
  memberIds = [],
  viewer,
  onOpenSubject,
}: {
  subject: string | null;
  memberIds?: string[];
  viewer: User;
  onOpenSubject?: (subject: string) => void;
}) {
  const theme = useTheme();
  const router = useRouter();
  const [problems, setProblems] = useState<ExpertProblem[]>([]);
  const [replies, setReplies] = useState<Map<string, ExpertReply[]>>(new Map());
  const [claim, setClaim] = useState<ExpertClaim | null>(null);
  const [snapshot, setSnapshot] = useState<SubjectSnapshot | null>(null);
  const [others, setOthers] = useState<SubjectSnapshot[]>([]);
  const [loading, setLoading] = useState(true);

  const memberKey = memberIds.join(',');
  const load = useCallback(async () => {
    if (!subject) {
      const snaps = await listSubjectSnapshots();
      setOthers(snaps);
      setProblems([]);
      setSnapshot(null);
      setClaim(null);
      setLoading(false);
      return;
    }
    const [rows, mine, snaps] = await Promise.all([
      listProblems(subject, memberKey ? memberKey.split(',') : []),
      getMyClaim(viewer.id, subject),
      listSubjectSnapshots(),
    ]);
    const grouped = new Map<string, ExpertReply[]>();
    await Promise.all(
      rows.map(async (row) => {
        grouped.set(row.id, await listReplies(row.id));
      }),
    );
    setProblems(rows);
    setReplies(grouped);
    setClaim(mine);
    setSnapshot(snaps.find((s) => sharesFocus([s.subject], [subject])) ?? null);
    setLoading(false);
  }, [subject, memberKey, viewer.id]);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => setLoading(false));
    }, [load]),
  );

  useEffect(() => onExpertsChanged(() => {
    load().catch(() => {});
  }), [load]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  }

  if (!subject) {
    return (
      <View style={styles.center}>
        <Ionicons name="chatbubbles-outline" size={40} color={theme.textTertiary} />
        <AppText variant="title3" center>
          Problems live on a subject
        </AppText>
        <AppText variant="subhead" tone="secondary" center>
          Open Founders, AI / ML, or Product. A city or company cluster is people, not a topic.
        </AppText>
        {onOpenSubject ? <ProblemSubjects snapshots={others} onOpen={onOpenSubject} /> : null}
      </View>
    );
  }

  const gate = snapshot ? describeSessionGate(snapshot.expertCount, snapshot.answerCount) : null;
  const admitted = claim?.status === 'admitted';
  const pending = claim?.status === 'pending';

  return (
    <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
      {gate ? (
        <View style={[styles.gate, { backgroundColor: gate.open ? theme.primarySoft : theme.surfaceSunken }]}>
          <AppText variant="callout" color={gate.open ? theme.primary : theme.text}>
            {gate.title}
          </AppText>
          <AppText variant="footnote" tone="secondary">
            {gate.detail}
          </AppText>
        </View>
      ) : null}

      <Button
        label="State a problem"
        icon="add"
        onPress={() => router.push(`/compose-problem?subject=${encodeURIComponent(subject)}` as Href)}
      />

      {admitted ? (
        <AppText variant="footnote" tone="primary">
          You are admitted in {subject}. Open a problem to answer.
        </AppText>
      ) : (
        <Button
          label={pending ? 'Your claim is in review' : 'Apply as an expert'}
          variant="secondary"
          icon={pending ? 'time-outline' : 'ribbon-outline'}
          disabled={pending}
          onPress={() => router.push(`/expert-apply?subject=${encodeURIComponent(subject)}` as Href)}
        />
      )}

      {problems.length === 0 ? (
        <AppText variant="subhead" tone="secondary" center style={styles.empty}>
          No problems in {subject} yet.
        </AppText>
      ) : (
        problems.map((problem) => {
          const voices = replies.get(problem.id) ?? [];
          return (
            <Pressable
              key={problem.id}
              onPress={() => router.push(`/problem/${problem.id}` as Href)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.card,
                { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.7 : 1 },
              ]}>
              <AppText variant="callout">{problem.title}</AppText>
              <AppText variant="footnote" tone="secondary" numberOfLines={2}>
                {problem.statement}
              </AppText>
              <View style={styles.meta}>
                <AppText variant="caption" tone="tertiary">
                  {problem.authorName.split(' ')[0]} · {timeAgo(problem.createdAt)}
                </AppText>
                <AppText variant="caption" color={voices.length ? theme.primary : theme.textTertiary}>
                  {replyLine(voices)}
                </AppText>
              </View>
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    padding: Spacing.xl,
  },
  list: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.huge,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.md,
  },
  gate: { borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.xs },
  card: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  meta: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.md, marginTop: Spacing.xs },
  empty: { marginTop: Spacing.md },
});
