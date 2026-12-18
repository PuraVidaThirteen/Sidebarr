import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tag } from '@/components/ui/tag';
import { TextField } from '@/components/ui/text-field';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import type { EventCalendar } from '@/data/types';
import { DEFAULT_EVENT_RADIUS_MILES, parseEventRadius } from '@/utils/geo';
import { useAuth } from '@/context/auth';
import { useTheme } from '@/hooks/use-theme';
import {
  connectEventbriteOrg,
  connectLumaCalendar,
  disconnectEventCalendar,
  listEventCalendars,
} from '@/services/data/events';

function errorMessage(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  return 'Could not update that calendar. Try again.';
}

export default function ConnectCalendar() {
  const theme = useTheme();
  const router = useRouter();
  const [kind, setKind] = useState<'luma' | 'eventbrite'>('luma');
  const [calendars, setCalendars] = useState<EventCalendar[]>([]);
  const [lumaUrl, setLumaUrl] = useState('');
  const [orgId, setOrgId] = useState('');
  const [token, setToken] = useState('');
  const [label, setLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { user, updateUser } = useAuth();
  const [radius, setRadius] = useState(String(user?.eventRadius ?? DEFAULT_EVENT_RADIUS_MILES));

  const commitRadius = () => {
    const next = parseEventRadius(radius);
    setRadius(String(next));
    if (user && next !== user.eventRadius) updateUser({ eventRadius: next });
  };

  const reload = useCallback(() => {
    listEventCalendars().then(setCalendars).catch(() => {});
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // Show the saved radius when it changes, without overwriting what's being typed.
  const [savedRadius, setSavedRadius] = useState(user?.eventRadius);
  if (user?.eventRadius !== savedRadius) {
    setSavedRadius(user?.eventRadius);
    if (user?.eventRadius != null) setRadius(String(user.eventRadius));
  }

  const add = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      if (kind === 'luma') await connectLumaCalendar(lumaUrl);
      else await connectEventbriteOrg(orgId, token, label);
      setLumaUrl('');
      setOrgId('');
      setToken('');
      setLabel('');
      reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = (cal: EventCalendar) => {
    const run = async () => {
      await disconnectEventCalendar(cal.id);
      reload();
    };
    if (Platform.OS === 'web') {
      run().catch((e) => setError(errorMessage(e)));
      return;
    }
    Alert.alert('Disconnect calendar', `Stop pulling events from ${cal.label}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disconnect',
        style: 'destructive',
        onPress: () => run().catch((e) => setError(errorMessage(e))),
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={theme.text} />
        </Pressable>
        <AppText variant="headline">Event calendars</AppText>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <AppText variant="subhead" tone="secondary">
            Paste a Luma calendar, event, or luma.link. We follow the hosting calendar and pull its upcoming events.
            Eventbrite still needs the org you own — its public search API is gone.
          </AppText>

          <TextField
            label="Radius (miles)"
            icon="navigate-outline"
            placeholder="30"
            keyboardType="number-pad"
            returnKeyType="done"
            value={radius}
            onChangeText={setRadius}
            onBlur={commitRadius}
            onSubmitEditing={commitRadius}
            hint="In-person events farther than this from your profile location are hidden. Virtual events always show."
          />

          {calendars.length ? (
            <View style={styles.list}>
              {calendars.map((cal) => (
                <Card key={cal.id} padded style={styles.row}>
                  <View style={styles.flex}>
                    <AppText variant="callout">{cal.label}</AppText>
                    <AppText variant="footnote" tone="tertiary">
                      {cal.source === 'luma' ? 'Luma' : 'Eventbrite'} · {cal.handle}
                    </AppText>
                  </View>
                  <Pressable onPress={() => remove(cal)} hitSlop={8} accessibilityLabel={`Disconnect ${cal.label}`}>
                    <Ionicons name="close-circle-outline" size={22} color={theme.textTertiary} />
                  </Pressable>
                </Card>
              ))}
            </View>
          ) : (
            <AppText variant="footnote" tone="tertiary">
              No calendars connected yet.
            </AppText>
          )}

          <View style={styles.modes}>
            <Tag label="Luma calendar" selected={kind === 'luma'} onPress={() => setKind('luma')} />
            <Tag label="Eventbrite org" selected={kind === 'eventbrite'} onPress={() => setKind('eventbrite')} />
          </View>

          {kind === 'luma' ? (
            <View style={styles.fields}>
              <TextField
                label="Public calendar URL"
                icon="link-outline"
                placeholder="https://luma.link/… or luma.com/…"
                autoCapitalize="none"
                autoCorrect={false}
                value={lumaUrl}
                onChangeText={setLumaUrl}
                hint="Calendar, event, or short link. No API key."
              />
            </View>
          ) : (
            <View style={styles.fields}>
              <TextField
                label="Organization id"
                icon="business-outline"
                placeholder="123456789012"
                autoCapitalize="none"
                value={orgId}
                onChangeText={setOrgId}
              />
              <TextField
                label="Private token"
                icon="key-outline"
                placeholder="Eventbrite private token"
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                value={token}
                onChangeText={setToken}
                hint="Eventbrite’s API only lists events this org owns. Stored on your account, not in the app binary."
              />
              <TextField
                label="Label (optional)"
                icon="pricetag-outline"
                placeholder="Our meetup org"
                value={label}
                onChangeText={setLabel}
              />
            </View>
          )}
        </ScrollView>

        <View style={styles.footer}>
          {error ? (
            <AppText variant="footnote" tone="accent">
              {error}
            </AppText>
          ) : null}
          <Button
            label={kind === 'luma' ? 'Connect Luma calendar' : 'Connect Eventbrite'}
            icon="add"
            loading={saving}
            disabled={kind === 'luma' ? !lumaUrl.trim() : !orgId.trim() || !token.trim()}
            onPress={add}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  flex: { flex: 1 },
  header: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerSpacer: { width: 26 },
  scroll: { paddingTop: Spacing.lg, paddingBottom: Spacing.xxl, gap: Spacing.lg },
  list: { gap: Spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, borderRadius: Radius.lg },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  fields: { gap: Spacing.lg },
  footer: { paddingBottom: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.sm },
});
