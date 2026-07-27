import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/ui/card';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { DEFAULT_NOTIF_PREFS, type NotifPrefs } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';

const ROWS: { key: keyof NotifPrefs; label: string; desc: string }[] = [
  { key: 'connection_requests', label: 'Connection requests', desc: 'When someone asks to connect with you' },
  { key: 'messages', label: 'Messages', desc: 'When you receive a new direct message' },
  { key: 'events', label: 'Event reminders', desc: 'Upcoming events you’ve RSVP’d to' },
];

export default function NotificationSettings() {
  const theme = useTheme();
  const router = useRouter();
  const { user, updateUser } = useAuth();

  if (!user) return <Redirect href="/(auth)/welcome" />;
  const prefs = { ...DEFAULT_NOTIF_PREFS, ...(user.notifPrefs ?? {}) };

  const set = (key: keyof NotifPrefs, value: boolean) => updateUser({ notifPrefs: { ...prefs, [key]: value } });

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={theme.text} />
        </Pressable>
        <AppText variant="headline">Notifications</AppText>
        <View style={styles.spacer} />
      </View>

      <View style={styles.content}>
        <Card padded>
          {ROWS.map((r, i) => (
            <View key={r.key}>
              {i > 0 ? <View style={[styles.divider, { backgroundColor: theme.border }]} /> : null}
              <View style={styles.row}>
                <View style={styles.flex}>
                  <AppText variant="callout">{r.label}</AppText>
                  <AppText variant="footnote" tone="secondary" style={styles.desc}>
                    {r.desc}
                  </AppText>
                </View>
                <Switch
                  value={prefs[r.key]}
                  onValueChange={(v) => set(r.key, v)}
                  trackColor={{ true: theme.primary, false: theme.borderStrong }}
                  thumbColor="#FFFFFF"
                />
              </View>
            </View>
          ))}
        </Card>

        <AppText variant="footnote" tone="tertiary" style={styles.note}>
          Your preferences are saved now. Delivering push notifications to the device requires a native build — it’s
          the next step for notifications.
        </AppText>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  header: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  spacer: { width: 26 },
  content: { paddingTop: Spacing.lg, gap: Spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.lg, paddingVertical: Spacing.md },
  divider: { height: StyleSheet.hairlineWidth },
  flex: { flex: 1 },
  desc: { marginTop: 4 },
  note: { paddingHorizontal: Spacing.sm },
});
