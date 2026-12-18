import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AppText } from '@/components/ui/text';
import { Fill, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import type { Person, User } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { quickConnect, type QuickConnectResult } from '@/services/data/connections';
import { getPersonById } from '@/services/data/people';
import { connectCodeFor, parseConnectCode } from '@/utils/connect-code';

type Mode = 'scan' | 'code';

/** Connect with someone in front of you: scan their code, or show them yours. */
export default function QuickConnect() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<Mode>(params.mode === 'code' ? 'code' : 'scan');

  if (!user) return null;

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(app)/discover' as Href))}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={theme.text} />
        </Pressable>
        <AppText variant="headline">Quick connect</AppText>
        <View style={styles.headerSpacer} />
      </View>

      <View style={[styles.segments, { backgroundColor: theme.surfaceSunken }]}>
        {(['scan', 'code'] as const).map((m) => (
          <Pressable
            key={m}
            onPress={() => setMode(m)}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
            style={[styles.segment, mode === m && { backgroundColor: theme.surfaceElevated }]}>
            <AppText variant="callout" tone={mode === m ? undefined : 'secondary'}>
              {m === 'scan' ? 'Scan code' : 'My code'}
            </AppText>
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {mode === 'scan' ? <Scanner me={user} /> : <MyCode me={user} />}
      </ScrollView>
    </SafeAreaView>
  );
}

function MyCode({ me }: { me: User }) {
  return (
    <Card padded elevated style={styles.centered}>
      <Avatar name={me.name} uri={me.avatar} size={72} />
      <AppText variant="title2" rounded center>
        {me.name}
      </AppText>
      {me.headline ? (
        <AppText variant="subhead" tone="secondary" center>
          {me.headline}
        </AppText>
      ) : null}
      {/* Always dark on white, in dark mode too: inverted codes often fail to scan. */}
      <View style={styles.qr} accessible accessibilityRole="image" accessibilityLabel="Your Sidebarr QR code">
        <QRCode value={connectCodeFor(me.id)} size={220} ecl="M" color="#000000" backgroundColor="#FFFFFF" />
      </View>
      <AppText variant="footnote" tone="secondary" center>
        Have them open People in Sidebarr and tap Scan code.
      </AppText>
    </Card>
  );
}

function Scanner({ me }: { me: User }) {
  const theme = useTheme();
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [looking, setLooking] = useState(false);
  const [person, setPerson] = useState<Person | null>(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<QuickConnectResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The camera reports the same code many times a second, faster than state updates.
  const busy = useRef(false);
  const lastRejected = useRef<string | null>(null);

  const reject = (raw: string, message: string) => {
    lastRejected.current = raw;
    setNotice(message);
  };

  const onScanned = async (raw: string) => {
    if (busy.current || raw === lastRejected.current) return;
    const id = parseConnectCode(raw);
    if (!id) return reject(raw, "That isn't a Sidebarr code.");
    if (id === me.id) return reject(raw, 'That is your own code. Scan theirs instead.');

    busy.current = true;
    setNotice(null);
    setLooking(true);
    const found = await getPersonById(id).catch(() => null);
    setLooking(false);
    if (!found) {
      busy.current = false;
      return reject(raw, "We couldn't load that member. Check your connection, then tap Try again.");
    }
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    setPerson(found);
  };

  const scanAgain = () => {
    busy.current = false;
    lastRejected.current = null;
    setPerson(null);
    setResult(null);
    setNotice(null);
  };

  const connect = async () => {
    if (!person) return;
    setSaving(true);
    setNotice(null);
    try {
      setResult(await quickConnect(person.id));
    } catch {
      setNotice('That did not save. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  if (person) {
    const firstName = person.name.split(' ')[0];
    return (
      <Card padded elevated style={styles.centered}>
        <Avatar name={person.name} uri={person.avatar} size={96} />
        <AppText variant="title2" rounded center>
          {person.name}
        </AppText>
        {person.headline ? (
          <AppText variant="subhead" tone="secondary" center>
            {person.headline}
          </AppText>
        ) : null}
        {result ? (
          <AppText variant="callout" center>
            {result === 'connected'
              ? `You and ${firstName} are connected.`
              : result === 'requested'
                ? `Request sent. If ${firstName} scans your code too, you'll be connected right away.`
                : `Ask ${firstName} to scan your code to connect.`}
          </AppText>
        ) : (
          <Button label={`Connect with ${firstName}`} icon="person-add" loading={saving} onPress={connect} />
        )}
        {notice ? (
          <AppText variant="footnote" tone="accent" center>
            {notice}
          </AppText>
        ) : null}
        <Button
          label="View profile"
          variant="secondary"
          onPress={() => router.replace(`/person/${person.id}` as Href)}
        />
        <Button label="Scan another" variant="ghost" disabled={saving} onPress={scanAgain} />
      </Card>
    );
  }

  if (!permission) return <ActivityIndicator color={theme.primary} />;

  if (!permission.granted) {
    return (
      <Card padded elevated style={styles.centered}>
        <Ionicons name="camera-outline" size={48} color={theme.primary} />
        <AppText variant="title3" center>
          Scan to connect
        </AppText>
        <AppText variant="subhead" tone="secondary" center>
          {permission.canAskAgain
            ? "Sidebarr needs your camera to read another member's code."
            : 'Camera access is off. Turn it on for Sidebarr in Settings.'}
        </AppText>
        {permission.canAskAgain ? (
          <Button label="Continue" onPress={requestPermission} />
        ) : Platform.OS !== 'web' ? (
          <Button label="Open Settings" onPress={() => Linking.openSettings().catch(() => {})} />
        ) : null}
      </Card>
    );
  }

  return (
    <View style={styles.scanner}>
      <View style={styles.camera}>
        <CameraView
          style={styles.cameraFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => void onScanned(data)}
          onMountError={() => setNotice("The camera didn't start. Close this screen and try again.")}
        />
        {looking ? (
          <View style={styles.looking}>
            <ActivityIndicator color="#FFFFFF" size="large" />
          </View>
        ) : null}
      </View>
      <AppText variant="subhead" tone={notice ? 'accent' : 'secondary'} center accessibilityLiveRegion="polite">
        {notice ?? 'Point your camera at the code on their My code screen.'}
      </AppText>
      {notice ? <Button label="Try again" variant="secondary" onPress={scanAgain} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
  },
  headerSpacer: { width: 26 },
  segments: {
    flexDirection: 'row',
    marginHorizontal: Spacing.xl,
    padding: Spacing.xs,
    borderRadius: Radius.md,
  },
  segment: { flex: 1, alignItems: 'center', paddingVertical: Spacing.sm, borderRadius: Radius.sm },
  body: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', padding: Spacing.xl },
  centered: { alignItems: 'center', gap: Spacing.md },
  qr: { padding: Spacing.lg, backgroundColor: '#FFFFFF', borderRadius: Radius.md },
  scanner: { gap: Spacing.lg },
  camera: { width: '100%', aspectRatio: 1, borderRadius: Radius.xl, overflow: 'hidden', backgroundColor: '#000000' },
  cameraFill: { flex: 1 },
  looking: { ...Fill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)' },
});
