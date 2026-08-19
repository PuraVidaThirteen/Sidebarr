import { Ionicons } from '@expo/vector-icons';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { AppText } from '@/components/ui/text';
import { MaxContentWidth, Radius, Spacing, Type } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import type { FeedPost } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { buildRankContext, DEFAULT_ALGORITHM, rankFeed } from '@/services/algorithm/engine';
import type { FeedAlgorithm } from '@/services/algorithm/types';
import { BUILT_IN_ALGORITHMS, getActiveAlgorithmId, getAlgorithms, setActiveAlgorithmId } from '@/services/data/algorithms';
import { getFeed, toggleVote, unreadNotificationCount } from '@/services/data/feed';
import { getNetworkPeople, type NetworkMember } from '@/services/data/network';
import { timeAgo } from '@/utils/format';

export default function Feed() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [unread, setUnread] = useState(0);

  // "Define your algorithm": the viewer's network powers graph signals, and the
  // active algorithm re-ranks the feed entirely client-side (no server cost).
  const [members, setMembers] = useState<NetworkMember[]>([]);
  const [algorithms, setAlgorithms] = useState<FeedAlgorithm[]>(BUILT_IN_ALGORITHMS);
  const [activeId, setActiveId] = useState(DEFAULT_ALGORITHM.id);

  const [rankSalt, setRankSalt] = useState(() => Date.now());

  const load = useCallback(async (q: string) => {
    try {
      const data = await getFeed(q);
      setPosts(data);
      setRankSalt(Date.now());
    } catch {
      // keep prior
    } finally {
      setLoading(false);
    }
  }, []);

  // Refetch feed + unread badge + algorithms whenever the tab regains focus (so
  // an algorithm created/edited on the builder screen shows up immediately).
  useFocusEffect(
    useCallback(() => {
      load(search);
      unreadNotificationCount().then(setUnread).catch(() => {});
      getNetworkPeople().then(setMembers).catch(() => {});
      getAlgorithms().then(setAlgorithms).catch(() => {});
      getActiveAlgorithmId().then(setActiveId).catch(() => {});
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load]),
  );

  // Debounced search.
  useEffect(() => {
    const t = setTimeout(() => load(search), 250);
    return () => clearTimeout(t);
  }, [search, load]);

  const activeAlgo = useMemo(
    () => algorithms.find((a) => a.id === activeId) ?? DEFAULT_ALGORITHM,
    [algorithms, activeId],
  );

  // Rank the raw (recency-ordered) feed through the active algorithm. Recomputes
  // only when the feed, network, or chosen algorithm changes.
  const ranked = useMemo(() => {
    const network = members.map((m) => m.person);
    const connectedIds = new Set(members.filter((m) => m.tie === 'connected').map((m) => m.person.id));
    const ctx = buildRankContext(user, network, connectedIds, Date.now(), rankSalt);
    return rankFeed(posts, activeAlgo, ctx);
  }, [posts, members, activeAlgo, user, rankSalt]);

  const selectAlgorithm = (id: string) => {
    setActiveId(id);
    setActiveAlgorithmId(id).catch(() => {});
  };

  const vote = (p: FeedPost) => {
    setPosts((prev) =>
      prev.map((x) => (x.id === p.id ? { ...x, voted: !x.voted, upvotes: x.upvotes + (x.voted ? -1 : 1) } : x)),
    );
    toggleVote(p.id, p.voted).catch(() => {});
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <FlatList
        data={ranked}
        keyExtractor={(p) => p.id}
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.sm, paddingBottom: Spacing.huge * 2 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.topRow}>
              <AppText variant="title1" rounded style={styles.flex}>
                Feed
              </AppText>
              <Pressable
                onPress={() => router.push('/notifications' as Href)}
                accessibilityLabel="Notifications"
                style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Ionicons name="notifications-outline" size={20} color={theme.text} />
                {unread > 0 ? (
                  <View style={[styles.badge, { backgroundColor: theme.accent, borderColor: theme.background }]}>
                    <AppText variant="caption" color="#FFFFFF" style={styles.badgeText}>
                      {unread > 9 ? '9+' : unread}
                    </AppText>
                  </View>
                ) : null}
              </Pressable>
              <Pressable onPress={() => router.push('/(app)/profile' as Href)} accessibilityLabel="Your profile" hitSlop={6}>
                <Avatar name={user?.name ?? 'You'} uri={user?.avatar} size={40} />
              </Pressable>
            </View>

            <View style={[styles.searchBar, { backgroundColor: theme.surfaceSunken }]}>
              <Ionicons name="search" size={18} color={theme.textTertiary} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search the feed"
                placeholderTextColor={theme.textTertiary}
                style={[styles.searchInput, { color: theme.text }]}
                autoCorrect={false}
                returnKeyType="search"
              />
              {search.length > 0 ? (
                <Pressable onPress={() => setSearch('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color={theme.textTertiary} />
                </Pressable>
              ) : null}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.algoRow}
              keyboardShouldPersistTaps="handled">
              {algorithms.map((algo) => {
                const active = algo.id === activeId;
                return (
                  <Pressable
                    key={algo.id}
                    onPress={() => selectAlgorithm(algo.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.algoChip,
                      { backgroundColor: active ? theme.primary : theme.surfaceSunken, borderColor: active ? theme.primary : theme.border },
                    ]}>
                    <Ionicons
                      name={(algo.icon as keyof typeof Ionicons.glyphMap) ?? 'options-outline'}
                      size={15}
                      color={active ? theme.onPrimary : theme.textSecondary}
                    />
                    <AppText variant="footnote" color={active ? theme.onPrimary : theme.textSecondary} style={styles.algoChipLabel}>
                      {algo.name}
                    </AppText>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => router.push('/algorithms' as Href)}
                accessibilityLabel="Manage algorithms"
                style={[styles.algoChip, styles.algoManage, { borderColor: theme.border }]}>
                <Ionicons name="options-outline" size={15} color={theme.primary} />
                <AppText variant="footnote" color={theme.primary} style={styles.algoChipLabel}>
                  Customize
                </AppText>
              </Pressable>
            </ScrollView>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(`/post/${item.id}` as Href)}
            style={({ pressed }) => [styles.card, { backgroundColor: theme.surface, borderColor: theme.border }, pressed && { opacity: 0.85 }]}>
            <Pressable
              onPress={() => vote(item)}
              hitSlop={8}
              accessibilityLabel={item.voted ? 'Remove upvote' : 'Upvote'}
              style={[styles.voteCol, { backgroundColor: item.voted ? theme.primarySoft : theme.surfaceSunken }]}>
              <Ionicons name="arrow-up" size={18} color={item.voted ? theme.primary : theme.textSecondary} />
              <AppText variant="footnote" color={item.voted ? theme.primary : theme.textSecondary} style={styles.voteCount}>
                {item.upvotes}
              </AppText>
            </Pressable>
            <View style={styles.flex}>
              <AppText variant="headline" numberOfLines={2}>
                {item.title}
              </AppText>
              {item.body ? (
                <AppText variant="subhead" tone="secondary" numberOfLines={2} style={styles.body}>
                  {item.body}
                </AppText>
              ) : null}
              <View style={styles.metaRow}>
                <AppText variant="caption" tone="tertiary" numberOfLines={1} style={styles.flex}>
                  {item.author.name} · {timeAgo(item.createdAt)}
                </AppText>
                <Ionicons name="chatbubble-outline" size={13} color={theme.textTertiary} />
                <AppText variant="caption" tone="tertiary">
                  {item.comments}
                </AppText>
              </View>
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          loading ? (
            <View style={styles.empty}>
              <ActivityIndicator color={theme.primary} />
            </View>
          ) : (
            <View style={styles.empty}>
              <Ionicons name="newspaper-outline" size={48} color={theme.textTertiary} />
              <AppText variant="headline" tone="secondary" center style={styles.emptyTitle}>
                {search ? 'No posts match your search' : 'The feed is quiet'}
              </AppText>
              <AppText variant="footnote" tone="tertiary" center>
                {search ? 'Try different words.' : 'Be the first to post something.'}
              </AppText>
            </View>
          )
        }
      />

      <Pressable
        onPress={() => router.push('/compose-post' as Href)}
        accessibilityLabel="New post"
        style={[styles.fab, { backgroundColor: theme.primary, bottom: Spacing.xl }]}>
        <Ionicons name="create" size={22} color={theme.onPrimary} />
        <AppText variant="callout" color={theme.onPrimary} style={styles.fabLabel}>
          Post
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.xl },
  header: { gap: Spacing.md, marginBottom: Spacing.md },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  flex: { flex: 1 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  badgeText: { fontSize: 10, lineHeight: 12, fontWeight: '800' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    height: 44,
    borderRadius: Radius.lg,
  },
  searchInput: { flex: 1, fontSize: Type.callout.fontSize, fontWeight: '500', padding: 0 },
  algoRow: { gap: Spacing.sm, paddingVertical: 2, paddingRight: Spacing.xl },
  algoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  algoManage: { backgroundColor: 'transparent' },
  algoChipLabel: { fontWeight: '700' },
  card: {
    flexDirection: 'row',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: Spacing.sm,
  },
  voteCol: {
    width: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.sm,
    gap: 2,
    alignSelf: 'flex-start',
  },
  voteCount: { fontWeight: '700' },
  body: { marginTop: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, marginTop: Spacing.sm },
  empty: { alignItems: 'center', gap: Spacing.sm, paddingTop: Spacing.huge },
  emptyTitle: { marginTop: Spacing.sm },
  fab: {
    position: 'absolute',
    right: Spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    height: 52,
    paddingHorizontal: Spacing.xl,
    borderRadius: Radius.pill,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  fabLabel: { fontWeight: '700' },
});
