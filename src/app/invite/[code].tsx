import { Ionicons } from '@expo/vector-icons';
import { type Href, Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import type { Person } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { acceptInvite, inviteFrom } from '@/services/data/find-people';
import { savePendingInvite } from '@/services/invite/pending';
import { parseInviteCode } from '@/utils/invite-code';

type State = 'loading' | 'ready' | 'saving' | 'connected' | 'invalid' | 'failed';

/** Opened from gather://invite/<code>, or after typing a code. */
export default function Invite() {
  const params = useLocalSearchParams<{ code: string }>();
  const code = parseInviteCode(params.code ?? '');
  const { user } = useAuth();
  if (!user || user.setupRequired) return <KeepForLater code={code} signedIn={!!user} />;
  return <InviteCard key={code} code={code} myId={user.id} />;
}

/** Not signed in yet: the tabs pick the invite up again after sign-in and setup. */
function KeepForLater({ code, signedIn }: { code: string | null; signedIn: boolean }) {
  const [kept, setKept] = useState(!code);
  useEffect(() => {
    if (code) savePendingInvite(code).finally(() => setKept(true));
  }, [code]);
  if (!kept) return null;
  return <Redirect href={(signedIn ? '/onboarding' : '/(auth)/welcome') as Href} />;
}

function InviteCard({ code, myId }: { code: string | null; myId: string }) {
  const theme = useTheme();
  const router = useRouter();
  const [state, setState] = useState<State>(code ? 'loading' : 'invalid');
  const [person, setPerson] = useState<Person | null>(null);

  const load = useCallback(() => {
    if (!code) return;
    inviteFrom(code)
      .then((from) => {
        setPerson(from);
        setState(from ? 'ready' : 'invalid');
      })
      .catch(() => setState('failed'));
  }, [code]);
  useEffect(load, [load]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/(app)/discover'));
  const connect = async () => {
    if (!code) return;
    setState('saving');
    try {
      await acceptInvite(code);
      setState('connected');
    } catch {
      setState('failed');
    }
  };
  const tryAgain = () => {
    setState('loading');
    load();
  };

  const firstName = person?.name.split(' ')[0];
  const mine = person?.id === myId;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={theme.text} />
        </Pressable>
      </View>
      <Card padded elevated style={styles.card}>
        {state === 'loading' ? (
          <ActivityIndicator color={theme.primary} />
        ) : state === 'invalid' ? (
          <>
            <AppText variant="title3" center>
              This invite isn&apos;t valid
            </AppText>
            <AppText variant="subhead" tone="secondary" center>
              It may have expired. Ask your friend for a new one, or search for them by name.
            </AppText>
            <Button label="Find someone" icon="search" onPress={() => router.replace('/find-people' as Href)} />
          </>
        ) : state === 'failed' ? (
          <>
            <AppText variant="subhead" center>
              That didn&apos;t go through. Check your connection and try again.
            </AppText>
            <Button label="Try again" variant="secondary" onPress={tryAgain} />
          </>
        ) : person ? (
          <>
            <Avatar name={person.name} uri={person.avatar} size={96} />
            <AppText variant="title2" rounded center>
              {person.name}
            </AppText>
            {person.headline ? (
              <AppText variant="subhead" tone="secondary" center>
                {person.headline}
              </AppText>
            ) : null}
            {mine ? (
              <AppText variant="callout" center>
                This is your own invite. Send it to a friend.
              </AppText>
            ) : state === 'connected' ? (
              <>
                <AppText variant="callout" center>
                  {`You and ${firstName} are connected.`}
                </AppText>
                <Button
                  label="View profile"
                  variant="secondary"
                  onPress={() => router.replace(`/person/${person.id}` as Href)}
                />
              </>
            ) : (
              <>
                <AppText variant="callout" center>
                  {`${firstName} invited you to connect.`}
                </AppText>
                <Button
                  label={`Connect with ${firstName}`}
                  icon="person-add"
                  loading={state === 'saving'}
                  onPress={connect}
                />
              </>
            )}
          </>
        ) : null}
      </Card>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  header: { height: 44, justifyContent: 'center' },
  card: { alignItems: 'center', gap: Spacing.md, marginTop: Spacing.lg },
});
