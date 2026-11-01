import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AvatarStack } from '@/components/avatar-stack';
import { LogoMark } from '@/components/brand/logo';
import { PressableCard } from '@/components/ui/card';
import { Tag } from '@/components/ui/tag';
import { AppText } from '@/components/ui/text';
import { Brand, Fill, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { EventSource, NetworkEvent } from '@/data/types';
import { formatEventDate, isEventPast, relativeDay } from '@/utils/format';

const SOURCE_META: Record<EventSource, { label: string; color: string }> = {
  luma: { label: 'Luma', color: '#F5522F' },
  eventbrite: { label: 'Eventbrite', color: '#F05537' },
  network: { label: 'Sidebarr', color: Brand.iris500 },
  discovery: { label: 'Discover', color: Brand.mint500 },
};

export function SourceBadge({ source }: { source: EventSource }) {
  const meta = SOURCE_META[source];
  return (
    <View style={[styles.source, { backgroundColor: meta.color }]}>
      <AppText variant="caption" color="#FFFFFF">
        {meta.label}
      </AppText>
    </View>
  );
}

export function EventCard({ event }: { event: NetworkEvent }) {
  const theme = useTheme();
  const router = useRouter();
  const extra = Math.max(0, event.attendeeCount - event.attendeeAvatars.length);
  const past = isEventPast(event.startsAt);
  const going = !!event.attending && !past;

  return (
    <PressableCard
      elevated
      style={[styles.card, past && styles.pastCard]}
      onPress={() => router.push(`/event/${event.id}`)}>
      <View style={styles.coverWrap}>
        {event.cover ? (
          <Image source={{ uri: event.cover }} style={styles.cover} contentFit="cover" transition={200} />
        ) : event.source === 'network' ? (
          <LinearGradient
            colors={[theme.gradientStart, theme.gradientEnd]}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={[styles.cover, styles.assemblyCover]}>
            <LogoMark size={36} />
            <AppText variant="headline" color="#FFFFFF" rounded>
              Sidebarr
            </AppText>
          </LinearGradient>
        ) : (
          <View style={[styles.cover, { backgroundColor: theme.surfaceSunken }]} />
        )}
        {event.cover ? <LinearGradient colors={['transparent', 'rgba(0,0,0,0.55)']} style={styles.coverGradient} /> : null}
        <View style={styles.coverTop}>
          <SourceBadge source={event.source} />
          <View style={styles.datePill}>
            <AppText variant="caption" color="#FFFFFF">
              {past ? 'Ended' : relativeDay(event.startsAt)}
            </AppText>
          </View>
        </View>
        <View style={styles.formatPill}>
          <Ionicons
            name={event.format === 'Virtual' ? 'videocam' : 'location'}
            size={12}
            color="#FFFFFF"
          />
          <AppText variant="caption" color="#FFFFFF">
            {event.format}
          </AppText>
        </View>
      </View>

      <View style={styles.body}>
        <AppText variant="footnote" tone="primary">
          {formatEventDate(event.startsAt)}
        </AppText>
        <AppText variant="title3" numberOfLines={2} style={styles.title}>
          {event.title}
        </AppText>

        <View style={styles.metaRow}>
          <Ionicons name="business-outline" size={14} color={theme.textTertiary} />
          <AppText variant="footnote" tone="secondary" numberOfLines={1} style={styles.flex}>
            {event.venue} · {event.city}
          </AppText>
          <AppText variant="footnote" tone="secondary">
            {event.price}
          </AppText>
        </View>

        <View style={styles.tags}>
          {event.tags.map((t) => (
            <Tag key={t} label={t} />
          ))}
        </View>

        <View style={styles.footer}>
          <View style={styles.attendees}>
            <AvatarStack uris={event.attendeeAvatars} extra={extra} size={26} />
            <AppText variant="footnote" tone="secondary" style={styles.flex}>
              {event.goingFriends > 0 ? `${event.goingFriends} connections going` : `${event.attendeeCount} attending`}
            </AppText>
          </View>
          <View
            style={[
              styles.rsvp,
              {
                backgroundColor: past
                  ? theme.surfaceSunken
                  : going
                    ? theme.attendingSoft
                    : theme.primarySoft,
              },
            ]}>
            <AppText
              variant="caption"
              color={going ? theme.attending : undefined}
              tone={past ? 'tertiary' : going ? undefined : 'primary'}>
              {past ? 'Ended' : going ? 'Going' : 'RSVP'}
            </AppText>
            {past ? null : going ? (
              <Ionicons name="checkmark" size={14} color={theme.attending} />
            ) : (
              <Ionicons name="chevron-forward" size={14} color={theme.primary} />
            )}
          </View>
        </View>
      </View>
    </PressableCard>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  pastCard: { opacity: 0.48 },
  coverWrap: { height: 150, backgroundColor: '#00000010' },
  cover: { ...Fill },
  assemblyCover: { alignItems: 'center', justifyContent: 'center', gap: Spacing.sm },
  coverGradient: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 70 },
  coverTop: {
    position: 'absolute',
    top: Spacing.md,
    left: Spacing.md,
    right: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  datePill: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  formatPill: {
    position: 'absolute',
    bottom: Spacing.md,
    left: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  source: { paddingHorizontal: Spacing.md, paddingVertical: 5, borderRadius: Radius.pill },
  body: { padding: Spacing.lg, gap: Spacing.sm },
  title: { marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  flex: { flex: 1 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginTop: 2 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, marginTop: Spacing.sm },
  attendees: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flex: 1 },
  rsvp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingLeft: Spacing.md,
    paddingRight: Spacing.sm,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
});
