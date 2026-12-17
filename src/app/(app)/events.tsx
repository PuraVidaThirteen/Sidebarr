import { Ionicons } from '@expo/vector-icons';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AssemblyHeader } from '@/components/brand/assembly-header';
import { EventCard } from '@/components/event-card';
import { Avatar } from '@/components/ui/avatar';
import { LoadError } from '@/components/ui/load-error';
import { AppText } from '@/components/ui/text';
import { Tag } from '@/components/ui/tag';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import type { EventSource, NetworkEvent } from '@/data/types';
import { useAuth } from '@/context/auth';
import { useTabRoot } from '@/hooks/use-tab-root';
import { useTheme } from '@/hooks/use-theme';
import { getEvents } from '@/services/data/events';
import { eventFitsViewer } from '@/services/matching/event-focus';
import { isSupabaseConfigured } from '@/services/supabase/client';
import { visibleEvents } from '@/utils/format';
import { DEFAULT_EVENT_RADIUS_MILES } from '@/utils/geo';

type Filter = 'all' | EventSource;
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All events' },
  { key: 'network', label: 'Sidebarr' },
  { key: 'luma', label: 'Luma' },
  { key: 'eventbrite', label: 'Eventbrite' },
  { key: 'discovery', label: 'From the web' },
];

export default function Events() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<Filter>('all');
  const [allEvents, setAllEvents] = useState<NetworkEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const live = isSupabaseConfigured && !failed;
  const listRef = useRef<FlatList<NetworkEvent>>(null);
  useTabRoot(listRef, () => setFilter('all'));

  const load = useCallback(() => {
    getEvents()
      .then((data) => {
        setAllEvents(data);
        setFailed(false);
      })
      // Keep whatever loaded last; never swap in demo events.
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  const retry = () => {
    setLoading(true);
    load();
  };

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const events = useMemo(() => {
    const visible = visibleEvents(allEvents);
    const focused = user ? visible.filter((e) => eventFitsViewer(e, user)) : visible;
    return filter === 'all' ? focused : focused.filter((e) => e.source === filter);
  }, [filter, allEvents, user]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
    <FlatList
      ref={listRef}
      data={events}
      keyExtractor={(e) => e.id}
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + Spacing.sm, paddingBottom: Spacing.huge * 2 },
      ]}
      showsVerticalScrollIndicator={false}
      renderItem={({ item }) => (
        <View style={styles.cardWrap}>
          <EventCard event={item} />
        </View>
      )}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <AssemblyHeader variant="title" />
            <View style={styles.headerRight}>
              <Pressable
                onPress={() => router.push('/messages' as Href)}
                accessibilityLabel="Messages"
                style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Ionicons name="chatbubble-ellipses-outline" size={18} color={theme.text} />
              </Pressable>
              <Pressable onPress={() => router.push('/(app)/profile' as Href)} accessibilityLabel="Your profile" hitSlop={6}>
                <Avatar name={user?.name ?? 'You'} uri={user?.avatar} size={40} />
              </Pressable>
            </View>
          </View>
          <View style={styles.subRow}>
            <AppText variant="subhead" tone="secondary" style={styles.flex}>
              {user?.location
                ? `In-person events within ${user.eventRadius ?? DEFAULT_EVENT_RADIUS_MILES} miles of ${user.location.split(',')[0]} that match your focus — or start a Sidebarr in your own words.`
                : 'Add your city on your profile. In-person events stay hidden until Sidebarr knows where you are.'}
            </AppText>
            <View
              style={[
                styles.sourcePill,
                { backgroundColor: live ? theme.primarySoft : theme.surfaceSunken },
              ]}>
              <View
                style={[styles.dot, { backgroundColor: live ? theme.success : theme.textTertiary }]}
              />
              <AppText variant="caption" tone={live ? 'primary' : 'tertiary'}>
                {live ? 'Live' : isSupabaseConfigured ? 'Offline' : 'Demo data'}
              </AppText>
            </View>
          </View>

          <FlatList
            data={FILTERS}
            horizontal
            keyExtractor={(f) => f.key}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filters}
            renderItem={({ item }) => (
              <Tag label={item.label} selected={filter === item.key} onPress={() => setFilter(item.key)} />
            )}
          />
        </View>
      }
      ListEmptyComponent={
        loading ? (
          <View style={styles.empty}>
            <ActivityIndicator color={theme.primary} />
          </View>
        ) : failed && allEvents.length === 0 ? (
          <LoadError what="events" onRetry={retry} />
        ) : (
          <View style={styles.empty}>
            <Ionicons name="calendar-outline" size={52} color={theme.textTertiary} />
            <AppText variant="subhead" tone="secondary" center style={styles.emptyText}>
              {user?.location
                ? 'Nothing in your radius matching your focus yet. Start a Sidebarr, or paste a Luma / Eventbrite link.'
                : 'Add your city on your profile to see in-person events near you.'}
            </AppText>
          </View>
        )
      }
    />
      <Pressable
        onPress={() => router.push('/compose-gathering' as Href)}
        accessibilityLabel="New Sidebarr"
        style={[styles.fab, { backgroundColor: theme.primary }]}>
        <Ionicons name="sparkles" size={20} color={theme.onPrimary} />
        <AppText variant="callout" color={theme.onPrimary} style={styles.fabLabel}>
          Sidebarr
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  header: { paddingHorizontal: Spacing.xl, gap: Spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flexShrink: 0 },
  subRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  flex: { flex: 1 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  filters: { gap: Spacing.sm, paddingVertical: Spacing.md, paddingRight: Spacing.xl },
  cardWrap: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.lg },
  empty: { alignItems: 'center', paddingTop: Spacing.huge, paddingHorizontal: Spacing.xl },
  emptyText: { marginTop: Spacing.md },
  fab: {
    position: 'absolute',
    right: Spacing.xl,
    bottom: Spacing.xl,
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
