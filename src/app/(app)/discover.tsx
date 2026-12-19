import { Ionicons } from '@expo/vector-icons';
import { type Href, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { LoadError } from '@/components/ui/load-error';
import { ConnectIntroModal } from '@/components/connect-intro-modal';
import { PersonCard } from '@/components/person-card';
import { AppText } from '@/components/ui/text';
import { Tag } from '@/components/ui/tag';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { INTEREST_POOL } from '@/data/mock';
import type { Person } from '@/data/types';
import { useTabRoot } from '@/hooks/use-tab-root';
import { useTheme } from '@/hooks/use-theme';
import { rankPeople, rankWithAgent } from '@/services/matching';
import { getCandidates, passCandidate, sendConnectionRequest } from '@/services/data/people';

export default function Discover() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();

  const [filter, setFilter] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [connected, setConnected] = useState<Set<string>>(new Set());
  const [candidates, setCandidates] = useState<Person[]>([]);
  const [aiRanked, setAiRanked] = useState<Person[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [connectTarget, setConnectTarget] = useState<Person | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const listRef = useRef<FlatList<Person>>(null);
  useTabRoot(listRef, () => setConnectTarget(null));

  const loadCandidates = useCallback((isActive: () => boolean = () => true) => {
    getCandidates()
      .then((data) => {
        if (isActive()) setFailed(false);
        return data;
      })
      .then((data) => isActive() && setCandidates(data))
      .catch(() => isActive() && setFailed(true))
      .finally(() => isActive() && setLoading(false));
  }, []);

  useEffect(() => {
    let active = true;
    loadCandidates(() => active);
    return () => {
      active = false;
    };
  }, [loadCandidates]);

  // Upgrade the ranking with the Claude matching agent once candidates load.
  // Fails silently → we keep the instant heuristic ranking below.
  useEffect(() => {
    if (!user || candidates.length === 0) return;
    let active = true;
    rankWithAgent(user, candidates)
      .then((r) => active && setAiRanked(r))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, candidates]);

  // Instant heuristic ranking, replaced by the AI ranking when it arrives.
  const people = useMemo(() => {
    const ranked = aiRanked ?? (user ? rankPeople(user, candidates) : candidates);
    return ranked
      .filter((p) => !dismissed.has(p.id) && !connected.has(p.id))
      .filter((p) => !filter || p.interests.includes(filter));
  }, [aiRanked, user, candidates, dismissed, connected, filter]);

  // Tapping Connect opens the intro modal; the request is sent once the user
  // confirms (so the AI-drafted note goes out with it).
  const handleConnect = (p: Person) => setConnectTarget(p);
  const sendRequest = (p: Person, message: string) => {
    setConnected((s) => new Set(s).add(p.id));
    sendConnectionRequest(p.id, message).catch(() => {
      setConnected((s) => {
        const next = new Set(s);
        next.delete(p.id);
        return next;
      });
      setNotice('That connection request did not save. They are still in your recommendations.');
    });
  };
  const handlePass = (p: Person) => {
    setDismissed((s) => new Set(s).add(p.id));
    setNotice(null);
    passCandidate(p.id).catch(() => {
      setDismissed((s) => {
        const next = new Set(s);
        next.delete(p.id);
        return next;
      });
      setNotice('That skip did not save. They are still in your recommendations.');
    });
  };

  return (
    <>
    <FlatList
      ref={listRef}
      data={people}
      keyExtractor={(p) => p.id}
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + Spacing.sm, paddingBottom: Spacing.huge },
      ]}
      showsVerticalScrollIndicator={false}
      renderItem={({ item }) => (
        <View style={styles.cardWrap}>
          <PersonCard person={item} onConnect={handleConnect} onPass={handlePass} />
        </View>
      )}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.topRow}>
            <AppText variant="title1" rounded style={styles.flex}>
              People
            </AppText>
            <View style={styles.actions}>
              <Pressable
                onPress={() => router.push('/messages' as Href)}
                style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
                accessibilityLabel="Messages">
                <Ionicons name="chatbubble-ellipses-outline" size={20} color={theme.text} />
              </Pressable>
              <Pressable
                onPress={() => router.push('/(app)/profile' as Href)}
                accessibilityLabel="Your profile"
                hitSlop={6}>
                <Avatar name={user?.name ?? 'You'} uri={user?.avatar} size={40} />
              </Pressable>
            </View>
          </View>

          <Pressable
            onPress={() => router.push('/find-people' as Href)}
            accessibilityRole="button"
            accessibilityLabel="Find someone"
            style={({ pressed }) => [
              styles.find,
              { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.8 : 1 },
            ]}>
            <Ionicons name="search" size={20} color={theme.textTertiary} />
            <AppText variant="body" tone="tertiary" numberOfLines={1} style={styles.flex}>
              Find someone by name, email, or phone
            </AppText>
          </Pressable>

          <View style={styles.quickConnect}>
            <View style={styles.flex}>
              <Button
                label="Scan code"
                icon="scan"
                size="md"
                onPress={() => router.push('/quick-connect?mode=scan' as Href)}
              />
            </View>
            <View style={styles.flex}>
              <Button
                label="My code"
                icon="qr-code"
                size="md"
                variant="secondary"
                onPress={() => router.push('/quick-connect?mode=code' as Href)}
              />
            </View>
          </View>

          <View style={[styles.banner, { backgroundColor: theme.primarySoft }]}>
            <Ionicons name="sparkles" size={18} color={theme.primary} />
            <AppText variant="footnote" tone="secondary" style={styles.flex}>
              <AppText variant="footnote" tone="primary">
                {connected.size > 0 ? `${connected.size} new connection${connected.size > 1 ? 's' : ''} today. ` : ''}
              </AppText>
              {loading
                ? 'Finding people who match your goals.'
                : failed
                  ? 'Your matches did not load.'
                  : aiRanked
                    ? `AI ranked ${people.length} people by how well they fit your goals.`
                    : `We found ${people.length} people who match your goals.`}
            </AppText>
          </View>

          <AppText variant="title3" style={styles.sectionTitle}>
            Recommended for you
          </AppText>
          <AppText variant="footnote" tone="tertiary">
            Swipe right to connect, left to skip. A skip stays on your account.
          </AppText>
          {notice ? (
            <AppText variant="footnote" tone="accent">
              {notice}
            </AppText>
          ) : null}

          <FlatList
            data={INTEREST_POOL}
            horizontal
            keyExtractor={(t) => t}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filters}
            renderItem={({ item }) => (
              <Tag
                label={item}
                selected={filter === item}
                onPress={() => setFilter((f) => (f === item ? null : item))}
              />
            )}
          />
        </View>
      }
      ListEmptyComponent={
        loading ? (
          <View style={styles.empty}>
            <ActivityIndicator color={theme.primary} />
          </View>
        ) : failed ? (
          <LoadError
            what="your matches"
            onRetry={() => {
              setLoading(true);
              loadCandidates();
            }}
          />
        ) : (
          <View style={styles.empty}>
            <Ionicons name="checkmark-done-circle-outline" size={56} color={theme.textTertiary} />
            <AppText variant="title3" center style={styles.emptyTitle}>
              You&apos;re all caught up
            </AppText>
            <AppText variant="subhead" tone="secondary" center>
              {filter
                ? 'No more matches for this interest. Try another filter.'
                : 'Check back soon — we refresh your matches every day.'}
            </AppText>
          </View>
        )
      }
    />
    {user ? (
      <ConnectIntroModal
        visible={!!connectTarget}
        user={user}
        person={connectTarget}
        onClose={() => setConnectTarget(null)}
        onSend={(message) => connectTarget && sendRequest(connectTarget, message)}
      />
    ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  header: { paddingHorizontal: Spacing.xl, gap: Spacing.lg },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  flex: { flex: 1 },
  find: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    height: 54,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.lg,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  quickConnect: { flexDirection: 'row', gap: Spacing.md },
  banner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md, borderRadius: 14 },
  sectionTitle: { marginTop: Spacing.xs },
  filters: { gap: Spacing.sm, paddingVertical: Spacing.xs, paddingRight: Spacing.xl },
  cardWrap: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.lg, overflow: 'visible' },
  empty: { alignItems: 'center', gap: Spacing.sm, paddingTop: Spacing.huge, paddingHorizontal: Spacing.xl },
  emptyTitle: { marginTop: Spacing.sm },
});
