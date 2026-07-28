import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import type { Connection } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';

type Action = { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; primary?: boolean };

export function ConnectionRow({
  connection,
  actions,
  caption,
}: {
  connection: Connection;
  actions?: Action[];
  caption?: string;
}) {
  const theme = useTheme();
  const router = useRouter();
  const { person } = connection;

  return (
    <View style={styles.row}>
      <Pressable style={styles.main} onPress={() => router.push(`/person/${person.id}`)}>
        <Avatar name={person.name} uri={person.avatar} size={52} />
        <View style={styles.info}>
          <AppText variant="headline" numberOfLines={1}>
            {person.name}
          </AppText>
          <AppText variant="footnote" tone="secondary" numberOfLines={1}>
            {person.headline}
          </AppText>
          {person.openTo.length > 0 ? (
            <View style={styles.goals}>
              <Ionicons name="flag" size={11} color={theme.accent} />
              {person.openTo.slice(0, 2).map((g) => (
                <View key={g} style={[styles.goalPill, { backgroundColor: theme.accentSoft }]}>
                  <AppText variant="caption" color={theme.accent} numberOfLines={1}>
                    {g}
                  </AppText>
                </View>
              ))}
            </View>
          ) : null}
          <AppText variant="caption" tone="tertiary" numberOfLines={1} style={styles.caption}>
            {caption ?? connection.context}
          </AppText>
        </View>
      </Pressable>

      {actions && actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((a) => (
            <Pressable
              key={a.label}
              onPress={a.onPress}
              accessibilityLabel={a.label}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.actionBtn,
                {
                  backgroundColor: a.primary ? theme.primary : theme.surfaceSunken,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}>
              <Ionicons name={a.icon} size={18} color={a.primary ? theme.onPrimary : theme.textSecondary} />
            </Pressable>
          ))}
        </View>
      ) : (
        <Ionicons name="chevron-forward" size={18} color={theme.textTertiary} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  info: { flex: 1, gap: 1 },
  goals: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginTop: 4 },
  goalPill: { paddingHorizontal: Spacing.sm, paddingVertical: 2, borderRadius: Radius.pill },
  caption: { marginTop: 2 },
  actions: { flexDirection: 'row', gap: Spacing.sm },
  actionBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
