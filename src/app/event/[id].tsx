import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvatarStack } from '@/components/avatar-stack';
import { AssemblyHeader } from '@/components/brand/assembly-header';
import { EventPeople } from '@/components/event/event-people';
import { SourceBadge } from '@/components/event-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tag } from '@/components/ui/tag';
import { AppText } from '@/components/ui/text';
import { Fill, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import type { NetworkEvent } from '@/data/types';
import { formatEventDate, isEventPast } from '@/utils/format';
import { useTheme } from '@/hooks/use-theme';
import { getEventById, setGoing } from '@/services/data/events';

function InfoRow({
  icon,
  title,
  subtitle,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
}) {
  const theme = useTheme();
  return (
    <View style={styles.infoRow}>
      <View style={[styles.infoIcon, { backgroundColor: theme.surfaceSunken }]}>
        <Ionicons name={icon} size={18} color={theme.primary} />
      </View>
      <View style={styles.flex}>
        <AppText variant="callout">{title}</AppText>
        <AppText variant="footnote" tone="secondary">
          {subtitle}
        </AppText>
      </View>
    </View>
  );
}

export default function EventDetail() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [event, setEvent] = useState<NetworkEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [rsvped, setRsvped] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    let active = true;
    getEventById(id)
      .then((e) => {
        if (!active) return;
        setEvent(e);
        setRsvped(!!e?.attending);
      })
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <SafeAreaView style={[styles.missing, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.primary} />
      </SafeAreaView>
    );
  }

  if (!event) {
    return (
      <SafeAreaView style={[styles.missing, { backgroundColor: theme.background }]}>
        <AppText variant="title3">Event not found</AppText>
        <Button label="Go back" fullWidth={false} variant="secondary" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  const extra = Math.max(0, event.attendeeCount - event.attendeeAvatars.length);
  const hasLocalAvatars = event.attendeeAvatars.length > 0;
  const sourceName = event.source === 'luma' ? 'Luma' : event.source === 'eventbrite' ? 'Eventbrite' : null;
  const countFromSource = !!event.sourceAttendeeCount && !hasLocalAvatars && !!sourceName;
  const past = isEventPast(event.startsAt);
  const assembly = event.source === 'network';
  const hasCover = Boolean(event.cover);

  const toggleGoing = async () => {
    if (saving) return;
    const next = !rsvped;
    setSaving(true);
    setSaveFailed(false);
    setRsvped(next);
    try {
      await setGoing(event.id, next);
    } catch {
      setRsvped(!next);
      setSaveFailed(true);
      setSaving(false);
      return;
    }
    // Reload for the real count: Luma's own guest count already includes people who registered there.
    const fresh = await getEventById(event.id).catch(() => null);
    if (fresh) setEvent(fresh);
    setSaving(false);
  };

  const registerOn = sourceName ?? 'the event page';
  const footerNote = saveFailed
    ? "Couldn't save that. Check your connection and try again."
    : rsvped
      ? `Sidebarr members can see you're going. Your ${sourceName ? `${sourceName} ` : ''}registration is separate.`
      : `Register on ${registerOn}, then tap I'm going so Sidebarr members can see you'll be there.`;

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.coverWrap}>
          {hasCover ? (
            <>
              <Image source={{ uri: event.cover }} style={[styles.cover, past && { opacity: 0.55 }]} contentFit="cover" transition={200} />
              <LinearGradient colors={['rgba(0,0,0,0.35)', 'transparent', 'rgba(0,0,0,0.35)']} style={StyleSheet.absoluteFill} />
            </>
          ) : assembly ? (
            <AssemblyHeader variant="cover" />
          ) : (
            <View style={[styles.cover, { backgroundColor: theme.surfaceSunken }]} />
          )}
          <SafeAreaView edges={['top']} style={styles.navBar}>
            <Pressable onPress={() => router.back()} style={styles.navBtn} accessibilityLabel="Back">
              <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
            </Pressable>
            <Pressable style={styles.navBtn} accessibilityLabel="Share">
              <Ionicons name="share-outline" size={20} color="#FFFFFF" />
            </Pressable>
          </SafeAreaView>
          {assembly && !hasCover ? null : (
            <View style={styles.coverBadge}>
              <SourceBadge source={event.source} />
            </View>
          )}
        </View>

        <View style={styles.container}>
          <View style={styles.tags}>
            {event.tags.map((t) => (
              <Tag key={t} label={t} tone="primary" />
            ))}
          </View>
          <AppText variant="title1" rounded style={styles.title}>
            {event.title}
          </AppText>
          <AppText variant="subhead" tone="secondary" style={styles.host}>
            Hosted by {event.host}
          </AppText>

          <Card padded style={styles.info}>
            <InfoRow icon="calendar-outline" title={formatEventDate(event.startsAt)} subtitle="Add to your calendar" />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <InfoRow
              icon={event.format === 'Virtual' ? 'videocam-outline' : 'location-outline'}
              title={event.venue}
              subtitle={`${event.city} · ${event.format}`}
            />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <InfoRow icon="pricetag-outline" title={event.price} subtitle="Ticket price" />
          </Card>

          {event.attendeeCount > 0 ? (
            <Card padded style={styles.attendeeCard}>
              {hasLocalAvatars ? (
                <AvatarStack uris={event.attendeeAvatars} extra={extra} size={34} />
              ) : (
                <View style={[styles.attendeeIcon, { backgroundColor: theme.surfaceSunken }]}>
                  <Ionicons name="people" size={18} color={theme.textSecondary} />
                </View>
              )}
              <View style={styles.flex}>
                <AppText variant="callout">{event.attendeeCount} attending</AppText>
                {event.goingFriends > 0 ? (
                  <AppText variant="footnote" tone="secondary">
                    {event.goingFriends} of your connections are going
                  </AppText>
                ) : countFromSource ? (
                  <AppText variant="footnote" tone="secondary">
                    On {sourceName} · Tap I&apos;m going to show up for your connections
                  </AppText>
                ) : null}
              </View>
            </Card>
          ) : null}

          <View style={styles.section}>
            <EventPeople eventId={event.id} />
          </View>

          {event.description ? (
            <View style={styles.section}>
              <AppText variant="headline" style={styles.sectionTitle}>
                About this event
              </AppText>
              <AppText variant="body" tone="secondary">
                {event.description}
              </AppText>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: theme.surface, borderTopColor: theme.border, paddingBottom: insets.bottom + Spacing.md },
        ]}>
        {event.url && !past ? (
          <View style={styles.external}>
            <AppText variant="footnote" tone={saveFailed ? 'accent' : 'secondary'}>
              {footerNote}
            </AppText>
            <View style={styles.actions}>
              <View style={styles.flex}>
                <Button
                  label="View event"
                  icon="open-outline"
                  variant="secondary"
                  onPress={() => Linking.openURL(event.url!).catch(() => {})}
                />
              </View>
              <View style={styles.flex}>
                <Button
                  label={rsvped ? 'Going' : "I'm going"}
                  icon={rsvped ? 'checkmark' : 'add'}
                  variant={rsvped ? 'secondary' : 'primary'}
                  accessibilityHint={rsvped ? 'Removes you from the list of people going' : undefined}
                  onPress={toggleGoing}
                />
              </View>
            </View>
          </View>
        ) : (
          <>
            <View style={styles.flex}>
              <AppText variant="caption" tone={saveFailed ? 'accent' : 'tertiary'}>
                {saveFailed ? "Couldn't save that. Try again." : event.price}
              </AppText>
              <AppText variant="headline">
                {past ? 'This event has ended' : rsvped ? "You're going" : 'Reserve your spot'}
              </AppText>
            </View>
            <View style={styles.rsvpBtn}>
              {past ? (
                <Button label="Ended" variant="secondary" disabled />
              ) : (
                <Button
                  label={rsvped ? 'Going' : 'RSVP'}
                  icon={rsvped ? 'checkmark' : 'add'}
                  variant={rsvped ? 'secondary' : 'primary'}
                  onPress={toggleGoing}
                />
              )}
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingBottom: Spacing.huge * 2 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.lg, padding: Spacing.xl },
  coverWrap: { height: 260, overflow: 'hidden' },
  cover: { ...Fill, backgroundColor: '#00000020' },
  navBar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: Spacing.lg },
  navBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.sm,
  },
  coverBadge: { position: 'absolute', bottom: Spacing.lg, left: Spacing.xl },
  container: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.xl, marginTop: Spacing.lg },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  title: { marginTop: Spacing.md },
  host: { marginTop: Spacing.xs },
  info: { marginTop: Spacing.xl, gap: Spacing.md },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  infoIcon: { width: 40, height: 40, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  divider: { height: StyleSheet.hairlineWidth },
  flex: { flex: 1 },
  attendeeCard: { marginTop: Spacing.lg, flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  attendeeIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  section: { marginTop: Spacing.xxl },
  sectionTitle: { marginBottom: Spacing.sm },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rsvpBtn: { width: 150 },
  external: { flex: 1, gap: Spacing.md, width: '100%', maxWidth: MaxContentWidth },
  actions: { flexDirection: 'row', gap: Spacing.md },
});
