import { Ionicons } from '@expo/vector-icons';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { DEFAULT_ALGORITHM } from '@/services/algorithm/engine';
import type { FeedAlgorithm } from '@/services/algorithm/types';
import {
  BUILT_IN_ALGORITHMS,
  getActiveAlgorithmId,
  getCustomAlgorithms,
  setActiveAlgorithmId,
} from '@/services/data/algorithms';

export default function AlgorithmsScreen() {
  const theme = useTheme();
  const router = useRouter();

  const [custom, setCustom] = useState<FeedAlgorithm[]>([]);
  const [activeId, setActiveId] = useState(DEFAULT_ALGORITHM.id);

  useFocusEffect(
    useCallback(() => {
      getCustomAlgorithms().then(setCustom).catch(() => {});
      getActiveAlgorithmId().then(setActiveId).catch(() => {});
    }, []),
  );

  const select = (id: string) => {
    setActiveId(id);
    setActiveAlgorithmId(id).catch(() => {});
  };

  const Row = ({ algo, last }: { algo: FeedAlgorithm; last?: boolean }) => {
    const active = algo.id === activeId;
    return (
      <View style={[styles.row, { borderColor: theme.border, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth }]}>
        <Pressable style={styles.rowMain} onPress={() => select(algo.id)} accessibilityRole="button" accessibilityState={{ selected: active }}>
          <View style={[styles.rowIcon, { backgroundColor: active ? theme.primary : theme.surfaceSunken }]}>
            <Ionicons
              name={(algo.icon as keyof typeof Ionicons.glyphMap) ?? 'options-outline'}
              size={18}
              color={active ? theme.onPrimary : theme.textSecondary}
            />
          </View>
          <View style={styles.flex}>
            <View style={styles.rowTitle}>
              <AppText variant="headline">{algo.name}</AppText>
              {algo.builtIn ? (
                <View style={[styles.badge, { backgroundColor: theme.surfaceSunken }]}>
                  <AppText variant="caption" tone="tertiary">
                    Built-in
                  </AppText>
                </View>
              ) : null}
            </View>
            {algo.description ? (
              <AppText variant="footnote" tone="secondary" numberOfLines={2} style={styles.rowDesc}>
                {algo.description}
              </AppText>
            ) : null}
          </View>
          {active ? <Ionicons name="checkmark-circle" size={22} color={theme.primary} /> : <View style={styles.check} />}
        </Pressable>
        {algo.builtIn ? (
          <Pressable
            onPress={() => router.push(`/algorithm/new?from=${algo.id}` as Href)}
            hitSlop={10}
            accessibilityLabel={`Duplicate ${algo.name} to customize`}
            style={styles.edit}>
            <Ionicons name="copy-outline" size={16} color={theme.textSecondary} />
          </Pressable>
        ) : (
          <Pressable
            onPress={() => router.push(`/algorithm/${algo.id}` as Href)}
            hitSlop={10}
            accessibilityLabel={`Edit ${algo.name}`}
            style={styles.edit}>
            <Ionicons name="pencil" size={16} color={theme.textSecondary} />
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={theme.text} />
        </Pressable>
        <AppText variant="headline">Feed algorithms</AppText>
        <View style={styles.spacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <AppText variant="footnote" tone="secondary" style={styles.intro}>
          Choose how your feed is ordered. Algorithms filter and re-rank the posts already in your network — they run
          on your device, so switching is instant and free.
        </AppText>

        <AppText variant="caption" tone="tertiary" style={styles.sectionLabel}>
          BUILT-IN
        </AppText>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {BUILT_IN_ALGORITHMS.map((a, i) => (
            <Row key={a.id} algo={a} last={i === BUILT_IN_ALGORITHMS.length - 1} />
          ))}
        </View>

        <AppText variant="caption" tone="tertiary" style={styles.sectionLabel}>
          YOUR ALGORITHMS
        </AppText>
        {custom.length ? (
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {custom.map((a, i) => (
              <Row key={a.id} algo={a} last={i === custom.length - 1} />
            ))}
          </View>
        ) : (
          <View style={[styles.empty, { borderColor: theme.border }]}>
            <Ionicons name="sparkles-outline" size={26} color={theme.textTertiary} />
            <AppText variant="footnote" tone="tertiary" center style={styles.emptyText}>
              You haven&apos;t defined any algorithms yet. Create one to weight what matters to you.
            </AppText>
          </View>
        )}

        <Pressable
          onPress={() => router.push('/algorithm/new' as Href)}
          accessibilityRole="button"
          style={[styles.newBtn, { borderColor: theme.primary }]}>
          <Ionicons name="add" size={20} color={theme.primary} />
          <AppText variant="headline" color={theme.primary}>
            New algorithm
          </AppText>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  header: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  spacer: { width: 26 },
  content: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingTop: Spacing.md, paddingBottom: Spacing.huge, gap: Spacing.sm },
  intro: { marginBottom: Spacing.sm },
  sectionLabel: { marginTop: Spacing.lg, marginLeft: 2, letterSpacing: 0.6 },
  card: { borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.md },
  rowIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  rowDesc: { marginTop: 2 },
  flex: { flex: 1 },
  check: { width: 22 },
  badge: { paddingHorizontal: Spacing.sm, paddingVertical: 2, borderRadius: Radius.sm },
  edit: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.lg },
  empty: { alignItems: 'center', gap: Spacing.sm, padding: Spacing.xl, borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed' },
  emptyText: { maxWidth: 260 },
  newBtn: {
    marginTop: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    height: 52,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
});
