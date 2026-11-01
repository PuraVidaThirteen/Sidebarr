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
import type { ExpertBooking, ExpertClaim, ExpertProblem, ExpertReply } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import {
  answerProblem,
  bookSession,
  getExpertProblem,
  getMyClaim,
  listMyBookings,
  listReplies,
  onExpertsChanged,
  snapshotFor,
} from '@/services/data/experts';
import { payForSession } from '@/services/payments/session';
import {
  describeSessionGate,
  EXPERT_SHARE_CENTS,
  formatUsd,
  PLATFORM_SHARE_CENTS,
  SESSION_MINUTES,
  SESSION_PRICE_CENTS,
} from '@/services/matching/expert-gate';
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
  const [bookings, setBookings] = useState<ExpertBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!problemId) return;
    const row = await getExpertProblem(problemId);
    setProblem(row);
    if (!row || !user) {
      setLoading(false);
      return;
    }
    const [voices, mine, booked] = await Promise.all([
      listReplies(row.id),
      getMyClaim(user.id, row.subject),
      listMyBookings(user.id),
    ]);
    setReplies(voices);
    setClaim(mine);
    setBookings(booked);
    setLoading(false);
  }, [problemId, user]);

  useEffect(() => {
    load().catch(() => setLoading(false));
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

  const confirmBooking = async (reply: ExpertReply) => {
    if (!user || !problem || bookingId) return;
    setBookingId(reply.id);
    setError(null);
    try {
      await payForSession({
        replyId: reply.id,
        problemId: problem.id,
        expertId: reply.expertId,
        expertName: reply.name,
      });
      await bookSession({ replyId: reply.id, askerId: user.id });
      setConfirmingId(null);
    } catch (e) {
      const message = errorMessage(e, 'Could not take payment.');
      if (message !== 'Payment canceled.') setError(message);
    } finally {
      setBookingId(null);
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
        <View style={styles.headerSpacer} />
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
              const booked = bookings.some((b) => b.replyId === reply.id);
              const mine = reply.expertId === user.id;
              const confirming = confirmingId === reply.id;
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
                  </View>
                  <AppText variant="body">{reply.body}</AppText>
                  {mine ? null : booked ? (
                    <AppText variant="footnote" tone="primary">
                      Booked · {SESSION_MINUTES} minutes · {formatUsd(SESSION_PRICE_CENTS)}
                    </AppText>
                  ) : gate.open && confirming ? (
                    <View style={styles.confirm}>
                      <AppText variant="footnote" tone="secondary">
                        You pay {formatUsd(SESSION_PRICE_CENTS)} with Apple Pay, Google Pay, or a card.{' '}
                        {reply.name.split(' ')[0]} receives {formatUsd(EXPERT_SHARE_CENTS)}. Sidebarr keeps{' '}
                        {formatUsd(PLATFORM_SHARE_CENTS)}, and the card fee comes out of that.
                      </AppText>
                      <Button
                        label={`Pay ${formatUsd(SESSION_PRICE_CENTS)}`}
                        icon="card-outline"
                        loading={bookingId === reply.id}
                        onPress={() => confirmBooking(reply)}
                      />
                      <Button label="Cancel" variant="ghost" onPress={() => setConfirmingId(null)} />
                    </View>
                  ) : gate.open ? (
                    <Button
                      label={`Book ${SESSION_MINUTES} minutes · ${formatUsd(SESSION_PRICE_CENTS)}`}
                      icon="calendar-outline"
                      onPress={() => {
                        setError(null);
                        setConfirmingId(reply.id);
                      }}
                    />
                  ) : null}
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
