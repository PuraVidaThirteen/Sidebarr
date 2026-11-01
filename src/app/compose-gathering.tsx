import { Ionicons } from '@expo/vector-icons';
import { type Href, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AssemblyHeader } from '@/components/brand/assembly-header';
import { GroupInviteModal } from '@/components/network/group-invite-modal';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { LocationField } from '@/components/ui/location-field';
import { Tag } from '@/components/ui/tag';
import { TextField } from '@/components/ui/text-field';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing, Type } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import type { EventFormat, GatheringDraft, Person } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { rankWithAgent } from '@/services/matching/agent';
import { createEvent } from '@/services/data/events';
import { createGroupThread } from '@/services/data/groups';
import { getNetworkPeople } from '@/services/data/network';
import { getCandidates } from '@/services/data/people';
import { searchVenues } from '@/services/data/places';
import { assembleGathering, previewEvent } from '@/services/matching/gathering';
import { parseGatheringAskSmart } from '@/services/matching/gathering-agent';

const EXAMPLES = [
  'Coffee next Friday with 10 climate people near me',
  'Small dinner Thursday with 4 fintech founders in SF who actually angel',
  'Tuesday salon for design leads in Brooklyn',
];

const FORMATS: EventFormat[] = ['In person', 'Virtual', 'Hybrid'];

function errorMessage(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  if (e && typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') {
    return (e as { message: string }).message;
  }
  return 'Could not start that Sidebarr. Try again.';
}

function splitWhen(iso: string | null): { date: string; time: string } {
  const d = iso ? new Date(iso) : (() => {
    const n = new Date();
    n.setDate(n.getDate() + 1);
    n.setHours(18, 0, 0, 0);
    return n;
  })();
  if (Number.isNaN(d.getTime())) return splitWhen(null);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

function joinWhen(date: string, time: string): string | null {
  const d = new Date(`${date}T${time}:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function whenChip(iso: string | null, fallback: string): string {
  if (!iso) return fallback || 'When';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback || 'When';
  return d.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function ComposeGathering() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();

  const [ask, setAsk] = useState('');
  const [step, setStep] = useState<'ask' | 'draft'>('ask');
  const [draft, setDraft] = useState<GatheringDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editingWhen, setEditingWhen] = useState(false);
  const [editingCity, setEditingCity] = useState(false);

  const whenParts = splitWhen(draft?.startsAt ?? null);
  const preview = useMemo(() => (draft && user ? previewEvent(draft, user.name) : null), [draft, user]);
  const cityHint = useMemo(() => {
    const raw = draft?.city?.trim() ?? '';
    if (!raw || /^(me|here|home)$/i.test(raw)) return user?.location?.trim() ?? '';
    return raw;
  }, [draft?.city, user?.location]);
  const searchVenue = useCallback(
    (q: string, signal?: AbortSignal) => searchVenues(q, { near: cityHint, signal }),
    [cityHint],
  );

  const close = () => {
    if (typeof router.canDismiss === 'function' && router.canDismiss()) router.dismiss();
    else router.back();
  };

  const patch = (partial: Partial<GatheringDraft>) => {
    setDraft((prev) => (prev ? { ...prev, ...partial } : prev));
  };

  const assemble = async (text: string) => {
    if (!user || !text.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const intent = await parseGatheringAskSmart(text, user);
      const [network, candidates] = await Promise.all([getNetworkPeople(), getCandidates()]);
      const connectedIds = new Set(network.filter((m) => m.tie === 'connected').map((m) => m.person.id));
      const byId = new Map<string, Person>();
      network.forEach((m) => byId.set(m.person.id, m.person));
      candidates.forEach((p) => {
        if (!byId.has(p.id)) byId.set(p.id, p);
      });
      let people = [...byId.values()];
      try {
        people = await rankWithAgent(
          { ...user, interests: intent.interests.length ? intent.interests : user.interests },
          people,
        );
      } catch {
        // Heuristic assemble still runs.
      }
      const next = assembleGathering(intent, user, people, connectedIds);
      const fallbackCity = user.location?.split(',')[0]?.trim() ?? '';
      const city = next.city.trim() && !/^(me|here|home)$/i.test(next.city.trim()) ? next.city : fallbackCity;
      setDraft({ ...next, city });
      setStep('draft');
      setEditingWhen(next.whenLabel.includes('suggested'));
      setEditingCity(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const dropGuest = (id: string) => {
    if (!draft) return;
    const person = draft.guests.find((g) => g.id === id);
    if (!person) return;
    patch({
      guests: draft.guests.filter((g) => g.id !== id),
      alternates: [person, ...draft.alternates.filter((a) => a.id !== id)],
    });
  };

  const addGuest = (person: Person) => {
    if (!draft) return;
    if (draft.guests.some((g) => g.id === person.id)) return;
    patch({
      guests: [...draft.guests, person],
      alternates: draft.alternates.filter((a) => a.id !== person.id),
    });
  };

  const sendInvites = async (message: string) => {
    if (!draft || !user || saving) return;
    const startsAt = draft.startsAt ?? joinWhen(whenParts.date, whenParts.time);
    if (!startsAt) {
      setError('Pick a date and time before inviting.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const event = await createEvent(
        {
          title: draft.title.trim(),
          host: user.name,
          startsAt,
          venue: draft.format === 'Virtual' ? draft.venue.trim() || 'Virtual' : draft.venue,
          city: draft.city,
          format: draft.format,
          price: 'Free',
        },
        user.name,
      );
      const threadId = await createGroupThread({
        title: event.title,
        eventId: event.id,
        members: draft.guests,
        firstMessage: message,
      });
      setInviteOpen(false);
      router.replace(`/group/${threadId}` as Href);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable
          onPress={step === 'draft' ? () => setStep('ask') : close}
          hitSlop={12}
          accessibilityLabel={step === 'draft' ? 'Back' : 'Cancel'}>
          <Ionicons name={step === 'draft' ? 'chevron-back' : 'close'} size={26} color={theme.text} />
        </Pressable>
        <AssemblyHeader compact />
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {step === 'ask' ? (
          <>
            <ScrollView
              contentContainerStyle={styles.scroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              {step === 'ask' ? <AssemblyHeader /> : null}
              <AppText variant="title2">Who should be in the room?</AppText>
              <AppText variant="subhead" tone="secondary">
                Say it in plain language. We find people, fill in the details, and invite them in Sidebarr — not email.
              </AppText>
              <View style={[styles.askBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <TextInput
                  value={ask}
                  onChangeText={setAsk}
                  placeholder="Coffee next Friday with 10 climate people near me…"
                  placeholderTextColor={theme.textTertiary}
                  multiline
                  autoFocus
                  style={[styles.askInput, { color: theme.text }]}
                />
              </View>
              <View style={styles.chips}>
                {EXAMPLES.map((ex) => (
                  <Tag key={ex} label={ex} onPress={() => setAsk(ex)} />
                ))}
              </View>
            </ScrollView>
            <View style={styles.footer}>
              {error ? (
                <AppText variant="footnote" tone="accent" style={styles.error}>
                  {error}
                </AppText>
              ) : null}
              <Button
                label="Sidebarr"
                icon="sparkles-outline"
                loading={busy}
                disabled={!ask.trim() || !user}
                onPress={() => assemble(ask)}
              />
              <Button
                label="Public event or paste a link"
                variant="ghost"
                icon="calendar-outline"
                onPress={() => router.replace('/compose-event' as Href)}
              />
            </View>
          </>
        ) : draft ? (
          <>
            <ScrollView
              contentContainerStyle={styles.scroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              <TextField
                label="Title"
                icon="chatbubble-ellipses-outline"
                value={draft.title}
                onChangeText={(title) => patch({ title })}
              />

              <View style={styles.chips}>
                <Tag
                  label={whenChip(draft.startsAt, draft.whenLabel)}
                  selected={editingWhen}
                  onPress={() => setEditingWhen((v) => !v)}
                />
                <Tag
                  label={cityHint || draft.city || 'City'}
                  selected={editingCity}
                  onPress={() => setEditingCity((v) => !v)}
                />
                <Tag label={`${draft.guests.length} people`} />
                {FORMATS.map((f) => (
                  <Tag key={f} label={f} selected={draft.format === f} onPress={() => patch({ format: f })} />
                ))}
                {draft.interests.map((i) => (
                  <Tag key={i} label={i} tone="primary" />
                ))}
                {draft.roles.map((r) => (
                  <Tag key={r} label={r} tone="accent" />
                ))}
              </View>

              {editingWhen ? (
                <View style={styles.fields}>
                  <TextField
                    label="Date"
                    icon="today-outline"
                    placeholder="YYYY-MM-DD"
                    autoCapitalize="none"
                    value={whenParts.date}
                    onChangeText={(date) => patch({ startsAt: joinWhen(date, whenParts.time), whenLabel: '' })}
                  />
                  <TextField
                    label="Time"
                    icon="time-outline"
                    placeholder="18:00"
                    autoCapitalize="none"
                    value={whenParts.time}
                    onChangeText={(time) => patch({ startsAt: joinWhen(whenParts.date, time), whenLabel: '' })}
                  />
                </View>
              ) : null}

              {editingCity ? (
                <LocationField
                  label="City"
                  value={draft.city === 'Me' ? cityHint : draft.city}
                  onChange={(city) => patch({ city })}
                  placeholder="Start typing a city"
                />
              ) : null}
              {draft.format !== 'Virtual' ? (
                <LocationField
                  label="Venue"
                  value={draft.venue}
                  onChange={(venue) => patch({ venue })}
                  placeholder="Cafe, office, park… leave blank if TBD"
                  search={searchVenue}
                  onSelect={(place) =>
                    patch({
                      venue: place.name ?? place.label,
                      city: place.city || draft.city,
                    })
                  }
                />
              ) : null}

              <AppText variant="headline" style={styles.section}>
                The room · {draft.guests.length} invited
              </AppText>
              <AppText variant="footnote" tone="secondary">
                These people will get the invite. Tap to drop someone.
              </AppText>
              {draft.guests.length === 0 ? (
                <AppText variant="subhead" tone="tertiary">
                  Nobody matched that ask yet. Add from alternates or try a broader prompt.
                </AppText>
              ) : (
                draft.guests.map((p) => (
                  <GuestRow key={p.id} person={p} variant="invited" onPress={() => dropGuest(p.id)} />
                ))
              )}

              {draft.alternates.length > 0 ? (
                <>
                  <AppText variant="headline" style={styles.section}>
                    Alternates
                  </AppText>
                  <AppText variant="footnote" tone="secondary">
                    Not invited yet. Tap + to add them to the room.
                  </AppText>
                  {draft.alternates.map((p) => (
                    <GuestRow key={p.id} person={p} variant="alternate" onPress={() => addGuest(p)} />
                  ))}
                </>
              ) : null}
            </ScrollView>
            <View style={styles.footer}>
              {error ? (
                <AppText variant="footnote" tone="accent" style={styles.error}>
                  {error}
                </AppText>
              ) : null}
              <Button
                label="Invite in Sidebarr"
                icon="chatbubbles-outline"
                loading={saving}
                disabled={draft.guests.length === 0 || !draft.title.trim()}
                onPress={() => setInviteOpen(true)}
              />
            </View>
          </>
        ) : (
          <View style={styles.center}>
            <ActivityIndicator color={theme.primary} />
          </View>
        )}
      </KeyboardAvoidingView>

      {user ? (
        <GroupInviteModal
          visible={inviteOpen}
          user={user}
          people={draft?.guests ?? []}
          event={preview}
          onClose={() => setInviteOpen(false)}
          onStart={sendInvites}
        />
      ) : null}
    </SafeAreaView>
  );
}

function GuestRow({
  person,
  onPress,
  variant,
}: {
  person: Person;
  onPress: () => void;
  variant: 'invited' | 'alternate';
}) {
  const theme = useTheme();
  const invited = variant === 'invited';
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.guest,
        invited
          ? { backgroundColor: theme.primarySoft, borderColor: theme.primary, borderWidth: 1.5 }
          : { backgroundColor: theme.surfaceSunken, borderColor: theme.border, borderWidth: 1, borderStyle: 'dashed' },
      ]}
      accessibilityLabel={invited ? `Remove ${person.name}` : `Add ${person.name}`}>
      <Avatar name={person.name} uri={person.avatar} size={44} ring={invited ? theme.primary : undefined} />
      <View style={styles.flex}>
        <View style={styles.guestName}>
          <AppText variant="callout" numberOfLines={1} style={styles.flex}>
            {person.name}
          </AppText>
          <View
            style={[
              styles.guestBadge,
              { backgroundColor: invited ? theme.primary : theme.surface },
            ]}>
            <AppText variant="caption" color={invited ? theme.onPrimary : theme.textTertiary}>
              {invited ? 'Invited' : 'Not in'}
            </AppText>
          </View>
        </View>
        <AppText variant="footnote" tone="secondary" numberOfLines={1}>
          {person.headline}
        </AppText>
        <AppText variant="caption" tone={invited ? 'primary' : 'tertiary'} numberOfLines={1}>
          {person.location ? `${person.location} · ${person.matchReason}` : person.matchReason}
        </AppText>
      </View>
      <View
        style={[
          styles.guestAction,
          { backgroundColor: invited ? theme.surface : theme.primary },
        ]}>
        <Ionicons
          name={invited ? 'close' : 'add'}
          size={16}
          color={invited ? theme.textSecondary : theme.onPrimary}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  flex: { flex: 1 },
  header: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  headerSpacer: { width: 26 },
  scroll: { paddingTop: Spacing.lg, paddingBottom: Spacing.xxl, gap: Spacing.lg },
  askBox: { minHeight: 140, borderRadius: Radius.lg, borderWidth: 1.5, padding: Spacing.lg },
  askInput: {
    flex: 1,
    minHeight: 110,
    fontSize: Type.body.fontSize,
    lineHeight: Type.body.lineHeight,
    fontWeight: '500',
    textAlignVertical: 'top',
    padding: 0,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  fields: { gap: Spacing.lg },
  section: { marginTop: Spacing.sm },
  guest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
  },
  guestName: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  guestBadge: { paddingHorizontal: Spacing.sm, paddingVertical: 2, borderRadius: Radius.pill },
  guestAction: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { paddingBottom: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.sm },
  error: { paddingBottom: Spacing.xs },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
