import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import type { NetworkEvent } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { formatEventDate, isEventPast, relativeDay } from '@/utils/format';

/**
 * Chronological list of events in one constellation. Date rail on the left,
 * one row per event — the map's "other view" of the same set.
 */
export function EventTimeline({
  events,
  emptyLabel,
  onSelect,
}: {
  events: NetworkEvent[];
  emptyLabel?: string;
  onSelect: (e: NetworkEvent) => void;
}) {
  const theme = useTheme();
  const sorted = [...events].sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  if (sorted.length === 0) {
    return (
      <View style={styles.empty}>
        <Ionicons name="calendar-outline" size={40} color={theme.textTertiary} />
        <AppText variant="subhead" tone="secondary" center>
          {emptyLabel ?? 'No events in this constellation yet.'}
        </AppText>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
      {sorted.map((e, i) => {
        const past = isEventPast(e.startsAt);
        const last = i === sorted.length - 1;
        const hue = e.attending ? theme.attending : theme.event;
        return (
          <Pressable
            key={e.id}
            onPress={() => onSelect(e)}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.65 }]}
            accessibilityRole="button"
            accessibilityLabel={`${e.title}, ${formatEventDate(e.startsAt)}${e.attending ? ', attending' : ''}`}>
            <View style={styles.rail}>
              <View style={[styles.dot, { backgroundColor: hue, opacity: past ? 0.4 : 1 }]}>
                <Ionicons name={e.attending ? 'checkmark' : 'calendar'} size={9} color="#FFFFFF" />
              </View>
              {last ? null : <View style={[styles.line, { backgroundColor: theme.border }]} />}
            </View>
            <View
              style={[
                styles.card,
                { borderColor: theme.border, backgroundColor: theme.surface, opacity: past ? 0.55 : 1 },
              ]}>
              <Image source={{ uri: e.cover }} style={styles.thumb} contentFit="cover" />
              <View style={styles.body}>
                <AppText variant="caption" color={hue}>
                  {e.attending ? 'Going · ' : ''}
                  {relativeDay(e.startsAt)} · {formatEventDate(e.startsAt)}
                </AppText>
                <AppText variant="callout" numberOfLines={2}>
                  {e.title}
                </AppText>
                <AppText variant="footnote" tone="secondary" numberOfLines={1}>
                  {e.city}
                  {e.venue ? ` · ${e.venue}` : ''}
                </AppText>
              </View>
              <Ionicons name="chevron-forward" size={16} color={theme.textTertiary} />
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.huge,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, padding: Spacing.xl },
  row: { flexDirection: 'row', gap: Spacing.md, minHeight: 88 },
  rail: { width: 18, alignItems: 'center' },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  line: { flex: 1, width: 2, marginTop: 2, borderRadius: 1 },
  card: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.sm,
    marginBottom: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  thumb: { width: 52, height: 52, borderRadius: Radius.md, backgroundColor: '#0002' },
  body: { flex: 1, gap: 2 },
});
