import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { SwipeableRow } from '@/components/swipeable-row';
import { Avatar } from '@/components/ui/avatar';
import { PressableCard } from '@/components/ui/card';
import { Tag } from '@/components/ui/tag';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { pluralize } from '@/utils/format';
import type { Person } from '@/data/types';

export function MatchBadge({ score }: { score: number }) {
  const theme = useTheme();
  const strong = score >= 90;
  const color = strong ? theme.success : theme.primary;
  return (
    <View style={[styles.match, { backgroundColor: strong ? theme.successSoft : theme.primarySoft }]}>
      <Ionicons name="flash" size={12} color={color} />
      <AppText variant="caption" color={color}>
        {score}% match
      </AppText>
    </View>
  );
}

export function PersonCard({
  person,
  onConnect,
  onPass,
}: {
  person: Person;
  onConnect?: (p: Person) => void;
  onPass?: (p: Person) => void;
}) {
  const theme = useTheme();
  const router = useRouter();

  return (
    <SwipeableRow
      itemKey={person.id}
      onSwipeLeft={onPass ? () => onPass(person) : undefined}
      onSwipeRight={onConnect ? () => onConnect(person) : undefined}
      leftLabel="Skip"
      rightLabel="Connect"
      leftIcon="close"
      rightIcon="person-add">
      <PressableCard elevated padded style={styles.card} onPress={() => router.push(`/person/${person.id}`)}>
        <View style={styles.top}>
          <Avatar name={person.name} uri={person.avatar} size={56} ring={person.matchScore >= 90 ? theme.success : undefined} />
          <View style={styles.headings}>
            <AppText variant="headline" numberOfLines={1}>
              {person.name}
            </AppText>
            <AppText variant="subhead" tone="secondary" numberOfLines={2} style={styles.headline}>
              {person.headline}
            </AppText>
            {person.expertise && person.expertise.length > 0 ? (
              <AppText variant="caption" tone="tertiary" numberOfLines={1}>
                Expertise · {person.expertise.slice(0, 3).join(', ')}
              </AppText>
            ) : null}
            <View style={styles.metaRow}>
              <Ionicons name="location-outline" size={13} color={theme.textTertiary} />
              <AppText variant="footnote" tone="tertiary" numberOfLines={1}>
                {person.location}
              </AppText>
            </View>
          </View>
          <MatchBadge score={person.matchScore} />
        </View>

        <View style={[styles.reason, { backgroundColor: theme.surfaceSunken }]}>
          <Ionicons name="sparkles-outline" size={14} color={theme.primary} />
          <AppText variant="footnote" tone="secondary" style={styles.flex}>
            {person.matchReason}
          </AppText>
        </View>

        {person.openTo.length > 0 ? (
          <View style={styles.goalsBlock}>
            <View style={styles.goalsLabel}>
              <Ionicons name="flag" size={12} color={theme.accent} />
              <AppText variant="caption" tone="tertiary">
                Networking for
              </AppText>
            </View>
            <View style={styles.tags}>
              {person.openTo.slice(0, 3).map((g) => (
                <Tag key={g} label={g} tone="accent" />
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.tags}>
          {person.interests.slice(0, 3).map((t) => (
            <Tag key={t} label={t} tone="primary" />
          ))}
        </View>

        {person.mutualConnections > 0 ? (
          <View style={styles.metaRow}>
            <Ionicons name="people-outline" size={14} color={theme.textTertiary} />
            <AppText variant="footnote" tone="tertiary">
              {pluralize(person.mutualConnections, 'mutual connection')}
            </AppText>
          </View>
        ) : null}

        {(onConnect || onPass) && (
          <View style={styles.actions}>
            {onPass ? (
              <PressableCard
                style={[styles.actionBtn, { borderColor: theme.border }]}
                onPress={() => onPass(person)}>
                <Ionicons name="close" size={20} color={theme.textSecondary} />
                <AppText variant="subhead" tone="secondary">
                  Skip
                </AppText>
              </PressableCard>
            ) : null}
            {onConnect ? (
              <PressableCard
                style={[styles.actionBtn, styles.connect, { backgroundColor: theme.primary, borderColor: theme.primary }]}
                onPress={() => onConnect(person)}>
                <Ionicons name="person-add" size={18} color={theme.onPrimary} />
                <AppText variant="subhead" color={theme.onPrimary}>
                  Connect
                </AppText>
              </PressableCard>
            ) : null}
          </View>
        )}
      </PressableCard>
    </SwipeableRow>
  );
}

const styles = StyleSheet.create({
  match: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    alignSelf: 'flex-start',
  },
  card: { gap: Spacing.md },
  top: { flexDirection: 'row', gap: Spacing.md, alignItems: 'flex-start' },
  headings: { flex: 1, gap: 2 },
  headline: { marginTop: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.md,
  },
  flex: { flex: 1 },
  goalsBlock: { gap: Spacing.sm },
  goalsLabel: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  actions: { flexDirection: 'row', gap: Spacing.md, marginTop: Spacing.xs },
  actionBtn: {
    flex: 1,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  connect: { flex: 1.4 },
});
