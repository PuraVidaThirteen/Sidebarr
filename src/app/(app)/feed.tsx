import { Ionicons } from '@expo/vector-icons';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReactionBar } from '@/components/reaction-bar';
import { SafetyButton } from '@/components/safety/report-block';
import { SwipeableRow } from '@/components/swipeable-row';
import { Avatar } from '@/components/ui/avatar';
import { LoadError } from '@/components/ui/load-error';
import { AppText } from '@/components/ui/text';
import { MaxContentWidth, Radius, Spacing, Type } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import type { ReactionKey } from '@/data/reactions';
import type { FeedPost } from '@/data/types';
import { useTabRoot } from '@/hooks/use-tab-root';
import { useTheme } from '@/hooks/use-theme';
import { buildRankContext, DEFAULT_ALGORITHM, rankFeed } from '@/services/algorithm/engine';
import type { FeedAlgorithm } from '@/services/algorithm/types';
import { BUILT_IN_ALGORITHMS, getActiveAlgorithmId, getAlgorithms, setActiveAlgorithmId } from '@/services/data/algorithms';
import { applyReactionToggle, cachePost, getFeed, onPostCreated, toggleReaction, unreadNotificationCount } from '@/services/data/feed';
import { getNetworkPeople, type NetworkMember } from '@/services/data/network';
import { timeAgo } from '@/utils/format';

export default function Feed() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [unread, setUnread] = useState(0);

  // "Define your algorithm": the viewer's network powers graph signals, and the
  // active algorithm re-ranks the feed entirely client-side (no server cost).
  const [members, setMembers] = useState<NetworkMember[]>([]);
  const [algorithms, setAlgorithms] = useState<FeedAlgorithm[]>(BUILT_IN_ALGORITHMS);
  const [activeId, setActiveId] = useState(DEFAULT_ALGORITHM.id);

  // When the feed last loaded. Ranking measures post age from here.
  const [rankSalt, setRankSalt] = useState(() => Date.now());
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const listRef = useRef<FlatList<FeedPost>>(null);
  useTabRoot(listRef);

  const [failed, setFailed] = useState(false);
  const load = useCallback(async (q: string) => {
    try {
      const data = await getFeed(q);
      setPosts((prev) => {
        // Keep a just-created post visible if the refetch raced the insert.
        const ids = new Set(data.map((p) => p.id));
        const pending = prev.filter((p) => p.mine && !ids.has(p.id));
        return pending.length ? [...pending, ...data] : data;
      });
      setRankSalt(Date.now());
      setFailed(false);
    } catch {
      setFailed(true); // keep prior posts
    } finally {
      setLoading(false);
    }
  }, []);

  // Compose lives on the root stack as a modal, so this tab often stays
  // focused underneath. Subscribe so a just-created post appears immediately
  // even when useFocusEffect does not re-run.
  useEffect(() => onPostCreated((post) => {
    setPosts((prev) => [post, ...prev.filter((p) => p.id !== post.id)]);
    setLoading(false);
  }), []);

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
    const ctx = buildRankContext(user, network, connectedIds, rankSalt, rankSalt);
    return rankFeed(posts, activeAlgo, ctx).filter((p) => !dismissed.has(p.id));
  }, [posts, members, activeAlgo, user, rankSalt, dismissed]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load(search);
    setRefreshing(false);
  }, [load, search]);

  const selectAlgorithm = (id: string) => {
    setActiveId(id);
    setActiveAlgorithmId(id).catch(() => {});
  };

  const openThread = (p: FeedPost) => {
    cachePost(p);
    router.push(`/post/${p.id}` as Href);
  };

  const hidePost = (id: string) => setDismissed((s) => new Set(s).add(id));

  const react = (p: FeedPost, key: ReactionKey) => {
    const on = p.myReactions.includes(key);
    setPosts((prev) => prev.map((x) => (x.id === p.id ? applyReactionToggle(x, key) : x)));
    toggleReaction(p.id, key, on).catch(() => {
      setPosts((prev) => prev.map((x) => (x.id === p.id ? applyReactionToggle(x, key) : x)));
    });
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <FlatList
        ref={listRef}
        data={ranked}
        keyExtractor={(p) => p.id}
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.sm, paddingBottom: Spacing.huge * 2 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.topRow}>
              <AppText variant="title1" rounded style={styles.flex}>
                Conversations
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
          <SwipeableRow
            itemKey={item.id}
            onSwipeLeft={() => hidePost(item.id)}
            onSwipeRight={() => openThread(item)}
            leftLabel="Hide"
            rightLabel="Reply"
            leftIcon="close"
            rightIcon="chatbubble-outline">
            <Pressable
              onPress={() => openThread(item)}
              style={({ pressed }) => [styles.card, { backgroundColor: theme.surface, borderColor: theme.border }, pressed && { opacity: 0.85 }]}>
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
                  {item.mine ? null : (
                    <SafetyButton
                      color={theme.textTertiary}
                      target={{
                        name: item.author.name,
                        userId: item.author.id,
                        targetType: 'post',
                        targetId: item.id,
                        onBlocked: () => setPosts((prev) => prev.filter((p) => p.author.id !== item.author.id)),
                      }}
                    />
                  )}
                  <Ionicons name="chatbubble-outline" size={13} color={theme.textTertiary} />
                  <AppText variant="caption" tone="tertiary">
                    {item.comments}
                  </AppText>
                </View>
                <View style={styles.reactRow}>
                  <ReactionBar counts={item.reactions} mine={item.myReactions} onToggle={(key) => react(item, key)} />
                </View>
              </View>
            </Pressable>
          </SwipeableRow>
        )}
        ListEmptyComponent={
          loading ? (
            <View style={styles.empty}>
              <ActivityIndicator color={theme.primary} />
            </View>
          ) : failed && posts.length === 0 ? (
            <LoadError
              what="the feed"
              onRetry={() => {
                setLoading(true);
                load(search);
              }}
            />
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
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: Spacing.sm,
  },
  body: { marginTop: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, marginTop: Spacing.sm },
  reactRow: { marginTop: Spacing.sm },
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
