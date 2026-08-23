import { Ionicons } from '@expo/vector-icons';
import { type Href, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { LocationField } from '@/components/ui/location-field';
import { Tag } from '@/components/ui/tag';
import { TextField } from '@/components/ui/text-field';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import type { EventFormat } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { createEvent, importEventFromUrl } from '@/services/data/events';

const FORMATS: EventFormat[] = ['In person', 'Virtual', 'Hybrid'];

function errorMessage(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  if (e && typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') {
    return (e as { message: string }).message;
  }
  return 'Could not save that event. Try again.';
}

export default function ComposeEvent() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const [mode, setMode] = useState<'create' | 'import'>('create');
  const [title, setTitle] = useState('');
  const [host, setHost] = useState(user?.name ?? '');
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [time, setTime] = useState('18:00');
  const [venue, setVenue] = useState('');
  const [city, setCity] = useState(user?.location ?? '');
  const [format, setFormat] = useState<EventFormat>('In person');
  const [price, setPrice] = useState('Free');
  const [url, setUrl] = useState('');
  const [importUrl, setImportUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dismiss = (eventId?: string) => {
    if (eventId) {
      router.replace(`/event/${eventId}`);
      return;
    }
    if (typeof router.canDismiss === 'function' && router.canDismiss()) router.dismiss();
    else router.back();
  };

  const submitCreate = async () => {
    if (!title.trim() || saving) return;
    const startsAt = new Date(`${date}T${time}:00`);
    if (Number.isNaN(startsAt.getTime())) {
      setError('Use a date like 2026-08-22 and a time like 18:00.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const event = await createEvent(
        {
          title,
          host: host.trim() || user?.name || 'Host',
          startsAt: startsAt.toISOString(),
          venue: format === 'Virtual' ? venue.trim() || 'Virtual' : venue,
          city,
          format,
          price,
          url,
        },
        user?.name,
      );
      dismiss(event.id);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const submitImport = async () => {
    if (!importUrl.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      const events = await importEventFromUrl(importUrl);
      if (!events.length) throw new Error('No upcoming events found at that link.');
      dismiss(events[0]?.id);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Cancel">
          <Ionicons name="close" size={26} color={theme.text} />
        </Pressable>
        <AppText variant="headline">Add event</AppText>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.modes}>
            <Tag label="Create" selected={mode === 'create'} onPress={() => setMode('create')} />
            <Tag label="Paste a link" selected={mode === 'import'} onPress={() => setMode('import')} />
          </View>

          {mode === 'import' ? (
            <View style={styles.fields}>
              <AppText variant="subhead" tone="secondary">
                Paste a public Luma or Eventbrite event. A calendar link imports its upcoming events.
              </AppText>
              <TextField
                label="Event URL"
                icon="link-outline"
                placeholder="https://luma.com/… or eventbrite.com/e/…"
                autoCapitalize="none"
                autoCorrect={false}
                value={importUrl}
                onChangeText={setImportUrl}
              />
            </View>
          ) : (
            <View style={styles.fields}>
              <TextField label="Title" icon="calendar-outline" placeholder="Founders breakfast" value={title} onChangeText={setTitle} />
              <TextField label="Host" icon="person-outline" placeholder="Your name or community" value={host} onChangeText={setHost} />
              <TextField
                label="Date"
                icon="today-outline"
                placeholder="YYYY-MM-DD"
                autoCapitalize="none"
                value={date}
                onChangeText={setDate}
              />
              <TextField
                label="Time"
                icon="time-outline"
                placeholder="18:00"
                autoCapitalize="none"
                value={time}
                onChangeText={setTime}
              />
              <LocationField value={city} onChange={setCity} placeholder="City" />
              {format !== 'Virtual' ? (
                <TextField label="Venue" icon="location-outline" placeholder="Cafe, office, park…" value={venue} onChangeText={setVenue} />
              ) : null}
              <AppText variant="subhead" tone="secondary" style={styles.formatLabel}>
                Format
              </AppText>
              <View style={styles.modes}>
                {FORMATS.map((f) => (
                  <Tag key={f} label={f} selected={format === f} onPress={() => setFormat(f)} />
                ))}
              </View>
              <TextField label="Price" icon="pricetag-outline" placeholder="Free" value={price} onChangeText={setPrice} />
              <TextField
                label="Ticket or details link (optional)"
                icon="open-outline"
                placeholder="https://"
                autoCapitalize="none"
                autoCorrect={false}
                value={url}
                onChangeText={setUrl}
              />
            </View>
          )}
        </ScrollView>

        <View style={styles.footer}>
          {error ? (
            <AppText variant="footnote" tone="accent" style={styles.error}>
              {error}
            </AppText>
          ) : null}
          {mode === 'import' ? (
            <Button label="Import event" icon="download-outline" loading={saving} disabled={!importUrl.trim()} onPress={submitImport} />
          ) : (
            <Button label="Publish event" icon="checkmark" loading={saving} disabled={!title.trim()} onPress={submitCreate} />
          )}
          <Button
            label="Connect a Luma calendar"
            variant="ghost"
            icon="link-outline"
            onPress={() => router.push('/connect-calendar' as Href)}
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
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  fields: { gap: Spacing.lg },
  formatLabel: { marginLeft: 2 },
  footer: { paddingBottom: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.sm },
  error: { paddingBottom: Spacing.xs },
});
