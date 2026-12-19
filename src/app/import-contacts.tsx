import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as WebBrowser from 'expo-web-browser';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Linking, Platform, Pressable, SectionList, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AppText } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { useTheme } from '@/hooks/use-theme';
import {
  getImportedContacts,
  importContacts,
  inviteMessage,
  markContactsInvited,
  MAX_INVITE,
  requestImportedConnection,
  type ImportedContact,
  type SidebarrMatch,
  parseLinkedInCsv,
} from '@/services/data/contacts';
import { getMyInviteCode } from '@/services/data/find-people';

/** LinkedIn's own "Download my data" page. The phone opens this in a browser window. */
const LINKEDIN_DOWNLOAD_URL = 'https://www.linkedin.com/mypreferences/d/download-my-data';

const STEPS = [
  'Open LinkedIn in the browser and sign in if it asks',
  'Select Connections, then request the archive',
  'When the file arrives, unzip it and pick Connections.csv below',
];

type Section = {
  key: string;
  title: string;
  subtitle: string;
  kind: 'here' | 'out';
  data: ImportedContact[];
};

function openLinkedInDownload() {
  WebBrowser.openBrowserAsync(LINKEDIN_DOWNLOAD_URL, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
  }).catch(() => {});
}

async function readFileText(uri: string): Promise<string> {
  if (Platform.OS === 'web') {
    const res = await fetch(uri);
    return res.text();
  }
  return FileSystem.readAsStringAsync(uri);
}

function detail(contact: ImportedContact): string {
  return [contact.position, contact.company].filter(Boolean).join(' · ') || contact.email || 'LinkedIn connection';
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) return String((error as { message: unknown }).message);
  return 'Something went wrong. Try again.';
}

/** The user sends this. Sidebarr does not email the list. */
async function deliverInvite(people: ImportedContact[], code: string | null): Promise<'sent' | 'copied' | 'dismissed'> {
  const message = inviteMessage(people.map((person) => person.name), code);
  const only = people.length === 1 ? people[0] : undefined;
  if (only?.email) {
    const url = `mailto:${encodeURIComponent(only.email)}?subject=${encodeURIComponent('Connect on Sidebarr')}&body=${encodeURIComponent(message)}`;
    await Linking.openURL(url);
    return 'sent';
  }
  if (Platform.OS === 'web') {
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ text: message });
        return 'sent';
      }
      await navigator.clipboard.writeText(message);
      return 'copied';
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return 'dismissed';
      throw error;
    }
  }
  const result = await Share.share({ message });
  return result.action === Share.dismissedAction ? 'dismissed' : 'sent';
}

export default function ImportContacts() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [existing, setExisting] = useState<ImportedContact[]>([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [status, setStatus] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    getImportedContacts()
      .then(setExisting)
      .catch((error) => setStatus({ tone: 'error', text: errorText(error) }));
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, () => setKeyboardOpen(true));
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const needle = query.trim().toLowerCase();
  const visible = useMemo(() => {
    if (!needle) return existing;
    return existing.filter((contact) =>
      [contact.name, contact.position, contact.company, contact.email].filter(Boolean).join(' ').toLowerCase().includes(needle),
    );
  }, [existing, needle]);
  const onSidebarr = visible.filter((contact) => contact.match);
  const notHere = visible.filter((contact) => !contact.match);

  const sections = useMemo<Section[]>(() => {
    const next: Section[] = [];
    if (onSidebarr.length > 0) {
      next.push({
        key: 'here',
        title: 'On Sidebarr',
        subtitle: 'Already here. Nothing connects until you ask.',
        kind: 'here',
        data: onSidebarr,
      });
    }
    if (notHere.length > 0) {
      next.push({
        key: 'out',
        title: 'Not on Sidebarr yet',
        subtitle: `Select up to ${MAX_INVITE}. You send the invite.`,
        kind: 'out',
        data: notHere,
      });
    }
    return next;
  }, [onSidebarr, notHere]);

  if (!user) return <Redirect href="/(auth)/welcome" />;

  const pickAndImport = async () => {
    setStatus(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'application/csv', 'application/vnd.ms-excel', '*/*'],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;

      setBusy(true);
      const text = await readFileText(result.assets[0].uri);
      const contacts = parseLinkedInCsv(text);
      if (contacts.length === 0) {
        setStatus({ tone: 'error', text: "That file didn't look like a LinkedIn Connections.csv." });
        return;
      }
      const saved = await importContacts(contacts);
      const next = await getImportedContacts();
      setExisting(next);
      setSelected(new Set());
      const people = next.length === 1 ? 'person' : 'people';
      setStatus({
        tone: 'ok',
        text: `Brought in ${saved.toLocaleString()}. Your private list has ${next.length.toLocaleString()} ${people}.`,
      });
    } catch (error) {
      setStatus({ tone: 'error', text: errorText(error) });
    } finally {
      setBusy(false);
    }
  };

  const toggle = (contact: ImportedContact) => {
    if (!contact.id || contact.match) return;
    if (!selected.has(contact.id) && selected.size >= MAX_INVITE) {
      setStatus({ tone: 'error', text: `You can invite ${MAX_INVITE} people at a time.` });
      return;
    }
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(contact.id!)) next.delete(contact.id!);
      else next.add(contact.id!);
      return next;
    });
  };

  const connect = async (contact: ImportedContact) => {
    const match = contact.match;
    if (!match || match.status === 'pending' || match.status === 'connected') return;
    setPendingId(match.profileId);
    setStatus(null);
    try {
      await requestImportedConnection(match);
      const status: SidebarrMatch['status'] = match.status === 'incoming' ? 'connected' : 'pending';
      setExisting((prev) =>
        prev.map((row) =>
          row.match?.profileId === match.profileId ? { ...row, match: { ...row.match, status } } : row,
        ),
      );
    } catch (error) {
      setStatus({ tone: 'error', text: errorText(error) });
    } finally {
      setPendingId(null);
    }
  };

  const inviteSelected = async () => {
    const people = existing.filter((contact) => contact.id && selected.has(contact.id) && !contact.match);
    if (people.length === 0) return;
    setInviting(true);
    setStatus(null);
    try {
      const outcome = await deliverInvite(people, await getMyInviteCode().catch(() => null));
      if (outcome === 'dismissed') return;
      const ids = people.map((person) => person.id!).filter(Boolean);
      await markContactsInvited(ids);
      const stamped = new Date().toISOString();
      setExisting((prev) => prev.map((row) => (row.id && ids.includes(row.id) ? { ...row, invitedAt: stamped } : row)));
      setSelected(new Set());
      setStatus({
        tone: 'ok',
        text:
          outcome === 'copied'
            ? 'Copied. Paste it into a message you send yourself.'
            : 'Ready to send. Sidebarr did not message anyone.',
      });
    } catch (error) {
      setStatus({ tone: 'error', text: errorText(error) });
    } finally {
      setInviting(false);
    }
  };

  const countLabel =
    existing.length === 0
      ? null
      : needle
        ? `${visible.length.toLocaleString()} of ${existing.length.toLocaleString()} · private to you`
        : `${existing.length.toLocaleString()} ${existing.length === 1 ? 'person' : 'people'} · private to you`;

  const showIntro = existing.length === 0;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={theme.text} />
        </Pressable>
      </View>

      {showIntro ? (
        <View>
          <View style={[styles.badge, { backgroundColor: '#0A66C2' }]}>
            <Ionicons name="logo-linkedin" size={26} color="#FFFFFF" />
          </View>
          <AppText variant="title1" rounded style={styles.title}>
            Import LinkedIn connections
          </AppText>
          <AppText variant="body" tone="secondary" style={styles.sub}>
            LinkedIn doesn&apos;t allow apps to read your connections directly, so bring your own export — it stays
            private to you and isn&apos;t shown to anyone else.
          </AppText>
          <Card padded style={styles.steps}>
            {STEPS.map((step, index) => (
              <Pressable
                key={step}
                onPress={index === 0 ? openLinkedInDownload : undefined}
                style={styles.stepRow}
                accessibilityRole={index === 0 ? 'link' : undefined}>
                <View style={[styles.stepNum, { backgroundColor: theme.primarySoft }]}>
                  <AppText variant="caption" tone="primary">
                    {index + 1}
                  </AppText>
                </View>
                <AppText variant="footnote" tone={index === 0 ? 'primary' : 'secondary'} style={styles.flex}>
                  {step}
                </AppText>
              </Pressable>
            ))}
          </Card>
        </View>
      ) : null}

      {status ? (
        <AppText variant="footnote" tone={status.tone === 'ok' ? 'primary' : 'accent'} style={styles.status}>
          {status.text}
        </AppText>
      ) : null}

      {countLabel ? (
        <View style={styles.listSection}>
          <AppText variant="headline">{countLabel}</AppText>
          <TextField
            icon="search"
            value={query}
            onChangeText={setQuery}
            placeholder="Search name, company, or title"
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
        </View>
      ) : null}

      <SectionList<ImportedContact, Section>
        style={styles.flex}
        sections={sections}
        keyExtractor={(item) => item.id ?? item.identity}
        extraData={`${selected.size}:${pendingId}:${needle}`}
        stickySectionHeadersEnabled
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets={false}
        removeClippedSubviews={false}
        initialNumToRender={30}
        contentContainerStyle={styles.scroll}
        ListFooterComponent={
          needle && existing.length > 0 && visible.length === 0 ? (
            <AppText variant="subhead" tone="secondary" style={styles.empty}>
              No one matches that search.
            </AppText>
          ) : null
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <AppText variant="title3">{section.title}</AppText>
            <AppText variant="footnote" tone="secondary">
              {section.subtitle}
            </AppText>
          </View>
        )}
        renderItem={({ item, section }) => {
          const open = () => {
            if (section.kind === 'out') toggle(item);
            else if (item.match) router.push(`/person/${item.match.profileId}`);
          };
          return (
            <View style={[styles.contactRow, { borderBottomColor: theme.border }]}>
              {section.kind === 'out' ? (
                <Pressable
                  onPress={() => toggle(item)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: !!item.id && selected.has(item.id) }}
                  accessibilityLabel={`Select ${item.name}`}
                  hitSlop={8}>
                  <Ionicons
                    name={item.id && selected.has(item.id) ? 'checkmark-circle' : 'ellipse-outline'}
                    size={26}
                    color={item.id && selected.has(item.id) ? theme.primary : theme.textTertiary}
                  />
                </Pressable>
              ) : null}
              <Pressable style={styles.main} onPress={open} accessibilityRole="button" accessibilityLabel={item.name}>
                <Avatar name={item.name} size={44} />
                <View style={styles.info}>
                  <AppText variant="callout" numberOfLines={1}>
                    {item.name}
                  </AppText>
                  <AppText variant="footnote" tone="secondary" numberOfLines={1}>
                    {section.kind === 'out' && item.invitedAt ? 'Invite sent · ' : ''}
                    {detail(item)}
                  </AppText>
                </View>
              </Pressable>
              <MatchAction contact={item} pending={pendingId === item.match?.profileId} onConnect={() => connect(item)} />
            </View>
          );
        }}
      />

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Spacing.lg) }]}>
        {selected.size > 0 ? (
          <Button
            label={`Invite ${selected.size}`}
            icon="paper-plane-outline"
            loading={inviting}
            onPress={inviteSelected}
          />
        ) : null}
        {keyboardOpen ? null : (
          <>
            <Button label="Open LinkedIn in browser" icon="open-outline" variant="secondary" onPress={openLinkedInDownload} />
            <Button
              label={existing.length > 0 ? 'Import another file' : 'Choose Connections.csv'}
              icon="cloud-upload-outline"
              variant={selected.size > 0 ? 'secondary' : 'primary'}
              loading={busy}
              onPress={pickAndImport}
            />
          </>
        )}
      </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function MatchAction({
  contact,
  pending,
  onConnect,
}: {
  contact: ImportedContact;
  pending: boolean;
  onConnect: () => void;
}) {
  const theme = useTheme();
  const match = contact.match;
  if (!match) return null;
  if (match.status === 'connected') {
    return (
      <AppText variant="caption" tone="primary">
        Connected
      </AppText>
    );
  }
  if (match.status === 'pending') {
    return (
      <AppText variant="caption" tone="secondary">
        Requested
      </AppText>
    );
  }
  const label = match.status === 'incoming' ? 'Accept' : 'Connect';
  return (
    <Pressable
      onPress={onConnect}
      disabled={pending}
      accessibilityRole="button"
      accessibilityLabel={`${label} with ${contact.name}`}
      style={({ pressed }) => [
        styles.connectBtn,
        { backgroundColor: theme.primary, opacity: pending ? 0.5 : pressed ? 0.85 : 1 },
      ]}>
      <AppText variant="caption" color={theme.onPrimary}>
        {pending ? '…' : label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  header: { height: 44, justifyContent: 'center' },
  scroll: { paddingBottom: Spacing.lg },
  badge: { width: 52, height: 52, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  title: { marginTop: Spacing.lg },
  sub: { marginTop: Spacing.sm },
  steps: { marginTop: Spacing.xl, gap: Spacing.md },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  stepNum: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  info: { flex: 1 },
  status: { marginTop: Spacing.lg },
  listSection: { marginTop: Spacing.sm, gap: Spacing.sm },
  sectionHeader: { marginTop: Spacing.xl, marginBottom: Spacing.sm, gap: 2 },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  connectBtn: { borderRadius: Radius.pill, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  empty: { marginTop: Spacing.lg },
  footer: { paddingTop: Spacing.sm, gap: Spacing.sm },
});
