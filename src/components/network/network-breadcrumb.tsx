import { Ionicons } from '@expo/vector-icons';
import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type Crumb = { key: string; label: string };

/**
 * Drill-down trail (Discover › Cluster › Person). Every segment is tappable to
 * jump straight back to that level — not just one step back.
 */
export function NetworkBreadcrumb({ crumbs, onJump }: { crumbs: Crumb[]; onJump: (index: number) => void }) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      {crumbs.map((c, i) => {
        const last = i === crumbs.length - 1;
        return (
          <Fragment key={c.key}>
            {i > 0 ? <Ionicons name="chevron-forward" size={14} color={theme.textTertiary} /> : null}
            <Pressable onPress={() => !last && onJump(i)} disabled={last} hitSlop={6}>
              <AppText variant="subhead" tone={last ? 'primary' : 'secondary'} numberOfLines={1} style={styles.crumb}>
                {c.label}
              </AppText>
            </Pressable>
          </Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, flexWrap: 'wrap' },
  crumb: { maxWidth: 160, fontWeight: '600' },
});
