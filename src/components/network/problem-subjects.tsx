import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { SubjectSnapshot } from '@/services/data/experts';
import { subjectChipLabel } from '@/services/matching/expert-gate';

/** Subject chips for the galaxy. Open subjects show the session price. */
export function ProblemSubjects({
  snapshots,
  onOpen,
}: {
  snapshots: SubjectSnapshot[];
  onOpen: (subject: string) => void;
}) {
  const theme = useTheme();
  if (snapshots.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <AppText variant="caption" tone="tertiary">
        Problems
      </AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {snapshots.map((s) => (
          <Pressable
            key={s.subject}
            onPress={() => onOpen(s.subject)}
            accessibilityRole="button"
            accessibilityLabel={subjectChipLabel(s)}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: s.open ? theme.primarySoft : theme.surfaceSunken,
                borderColor: s.open ? theme.primary : theme.border,
                opacity: pressed ? 0.7 : 1,
              },
            ]}>
            <AppText variant="caption" color={s.open ? theme.primary : theme.textSecondary}>
              {subjectChipLabel(s)}
            </AppText>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: Spacing.sm, gap: Spacing.xs },
  row: { gap: Spacing.sm, paddingVertical: 2 },
  chip: {
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
  },
});
