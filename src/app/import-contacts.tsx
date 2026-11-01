import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as WebBrowser from 'expo-web-browser';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { useTheme } from '@/hooks/use-theme';
import {
  getImportedContacts,
  importContacts,
  type ImportedContact,
  parseLinkedInCsv,
} from '@/services/data/contacts';

/** LinkedIn's own "Download my data" page. The phone opens this in a browser window. */
const LINKEDIN_DOWNLOAD_URL = 'https://www.linkedin.com/mypreferences/d/download-my-data';

const STEPS = [
  'Open LinkedIn in the browser and sign in if it asks',
  'Select Connections, then request the archive',
  'When the file arrives, unzip it and pick Connections.csv below',
];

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

export default function ImportContacts() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();

  const [existing, setExisting] = useState<ImportedContact[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    getImportedContacts()
      .then(setExisting)
      .catch(() => {});
  }, []);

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
      setExisting(await getImportedContacts());
      setStatus({ tone: 'ok', text: `Imported ${saved} connection${saved === 1 ? '' : 's'} from LinkedIn.` });
    } catch (e) {
      const msg =
        e instanceof Error
          ? e.message
          : e && typeof e === 'object' && 'message' in e
            ? String((e as { message: unknown }).message)
            : 'Import failed. Try again.';
      setStatus({ tone: 'error', text: msg });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={theme.text} />
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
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
          {STEPS.map((s, i) => (
            <Pressable
              key={i}
              onPress={i === 0 ? openLinkedInDownload : undefined}
              style={styles.stepRow}
              accessibilityRole={i === 0 ? 'link' : undefined}>
              <View style={[styles.stepNum, { backgroundColor: theme.primarySoft }]}>
                <AppText variant="caption" tone="primary">
                  {i + 1}
                </AppText>
              </View>
              <AppText variant="footnote" tone={i === 0 ? 'primary' : 'secondary'} style={styles.flex}>
                {s}
              </AppText>
            </Pressable>
          ))}
        </Card>

        {status ? (
          <AppText variant="footnote" tone={status.tone === 'ok' ? 'primary' : 'accent'} style={styles.status}>
            {status.text}
          </AppText>
        ) : null}

        {existing.length > 0 ? (
          <View style={styles.listSection}>
            <AppText variant="headline" style={styles.listTitle}>
              Imported ({existing.length})
            </AppText>
            <Card padded>
              {existing.slice(0, 50).map((c, i) => (
                <View key={c.id ?? `${c.name}-${i}`}>
                  {i > 0 ? <View style={[styles.divider, { backgroundColor: theme.border }]} /> : null}
                  <View style={styles.contactRow}>
                    <Avatar name={c.name} size={44} />
                    <View style={styles.flex}>
                      <AppText variant="callout" numberOfLines={1}>
                        {c.name}
                      </AppText>
                      <AppText variant="footnote" tone="secondary" numberOfLines={1}>
                        {[c.position, c.company].filter(Boolean).join(' · ') || c.email || 'LinkedIn connection'}
                      </AppText>
                    </View>
                  </View>
                </View>
              ))}
            </Card>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <Button label="Open LinkedIn in browser" icon="open-outline" variant="secondary" onPress={openLinkedInDownload} />
        <Button
          label={existing.length > 0 ? 'Import another file' : 'Choose Connections.csv'}
          icon="cloud-upload-outline"
          loading={busy}
          onPress={pickAndImport}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  header: { height: 44, justifyContent: 'center' },
  scroll: { paddingBottom: Spacing.huge },
  badge: { width: 52, height: 52, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  title: { marginTop: Spacing.lg },
  sub: { marginTop: Spacing.sm },
  steps: { marginTop: Spacing.xl, gap: Spacing.md },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  stepNum: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  status: { marginTop: Spacing.lg },
  listSection: { marginTop: Spacing.xxl, gap: Spacing.md },
  listTitle: {},
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 56 },
  footer: { paddingBottom: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.sm },
});
