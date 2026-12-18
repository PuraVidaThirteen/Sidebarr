import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { type Href, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConnectIntroModal } from '@/components/connect-intro-modal';
import { SafetyButton } from '@/components/safety/report-block';
import { OutlineSections } from '@/components/profile/outline';
import { PersonRelevanceRadar } from '@/components/network/person-relevance-radar';
import { MatchBadge } from '@/components/person-card';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tag } from '@/components/ui/tag';
import { AppText } from '@/components/ui/text';
import { Fill, MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import type { ConnectionStatus, Person } from '@/data/types';
import { pluralize } from '@/utils/format';
import { useTheme } from '@/hooks/use-theme';
import { getConnectionWith, setConnectionStatus } from '@/services/data/connections';
import { getMessages } from '@/services/data/messages';
import { getPersonById, sendConnectionRequest } from '@/services/data/people';
import { scorePerson } from '@/services/matching';
import { relevanceScore } from '@/services/matching/relevance';

/** `checking` until we know; `unknown` when the lookup failed, so a tap checks again. */
type Link = { status: ConnectionStatus | 'none' | 'checking' | 'unknown'; connectionId?: string };

const CONNECT_BUTTON = {
  none: { label: 'Connect', icon: 'person-add' },
  checking: { label: 'Connect', icon: 'person-add' },
  unknown: { label: 'Connect', icon: 'person-add' },
  pending: { label: 'Request sent', icon: 'checkmark' },
  incoming: { label: 'Accept request', icon: 'checkmark' },
  connected: { label: 'Connected', icon: 'checkmark' },
} as const;

export default function PersonDetail() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();

  const [person, setPerson] = useState<Person | null>(null);
  const [loading, setLoading] = useState(true);
  const [link, setLink] = useState<Link>({ status: 'checking' });
  const [introOpen, setIntroOpen] = useState(false);
  const [lastActivityAt, setLastActivityAt] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getPersonById(id)
      .then((p) => {
        if (!active) return;
        if (!p) return setPerson(null);
        // Fill the match score/reason for this viewer.
        if (user) {
          const { score, reason } = scorePerson(user, p);
          setPerson({ ...p, matchScore: score, matchReason: reason });
        } else {
          setPerson(p);
        }
      })
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id, user]);

  const checkLink = useCallback(async (): Promise<Link> => {
    try {
      const current = await getConnectionWith(id);
      return current ? { status: current.status, connectionId: current.id } : { status: 'none' };
    } catch {
      return { status: 'unknown' };
    }
  }, [id]);

  // Check on every visit: they may have accepted since you last looked.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      checkLink().then((next) => active && setLink(next));
      return () => {
        active = false;
      };
    }, [checkLink]),
  );

  // Recent-activity signal for the match radar: when we last messaged.
  useEffect(() => {
    let active = true;
    getMessages(id)
      .then((msgs) => active && setLastActivityAt(msgs.length ? msgs[msgs.length - 1].createdAt : null))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <SafeAreaView style={[styles.missing, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.primary} />
      </SafeAreaView>
    );
  }

  if (!person) {
    return (
      <SafeAreaView style={[styles.missing, { backgroundColor: theme.background }]}>
        <AppText variant="title3">Person not found</AppText>
        <Button label="Go back" fullWidth={false} variant="secondary" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  const onConnectPress = async () => {
    if (link.status === 'none') return setIntroOpen(true);
    if (link.status === 'incoming' && link.connectionId) {
      setLink({ ...link, status: 'connected' }); // optimistic
      try {
        await setConnectionStatus(link.connectionId, 'accepted');
      } catch {
        setLink(link);
        Alert.alert('Could not accept', 'Try again in a moment.');
      }
      return;
    }
    if (link.status === 'unknown') {
      setLink({ status: 'checking' });
      const next = await checkLink();
      setLink(next);
      if (next.status === 'none') setIntroOpen(true);
      if (next.status === 'unknown') Alert.alert('Could not connect', 'Check your connection and try again.');
    }
  };

  const sendRequest = async (message: string) => {
    setLink({ status: 'pending' }); // optimistic
    try {
      await sendConnectionRequest(person.id, message);
    } catch (error) {
      // 23505: the same request was already saved.
      if ((error as { code?: string }).code === '23505') return;
      setLink({ status: 'none' });
      Alert.alert('Request not sent', 'Try again in a moment.');
    }
  };

  const connectButton = CONNECT_BUTTON[link.status];
  const linkSettled = link.status === 'connected' || link.status === 'pending';

  const relevance = user ? relevanceScore(user, person, { lastActivityAt }) : null;

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.heroWrap}>
          <LinearGradient
            colors={[theme.gradientStart, theme.gradientEnd]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.hero}
          />
          <SafeAreaView edges={['top']} style={styles.navBar}>
            <Pressable onPress={() => router.back()} style={styles.navBtn} accessibilityLabel="Back">
              <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
            </Pressable>
            {user && user.id !== person.id ? (
              <SafetyButton
                color="#FFFFFF"
                target={{
                  name: person.name,
                  userId: person.id,
                  targetType: 'profile',
                  targetId: person.id,
                  onBlocked: () => router.back(),
                }}
              />
            ) : (
              <View style={styles.navBtn} />
            )}
          </SafeAreaView>
        </View>

        <View style={styles.container}>
          <View style={styles.identity}>
            <Avatar name={person.name} uri={person.avatar} size={104} ring={theme.surface} />
            <View style={styles.matchWrap}>
              <MatchBadge score={person.matchScore} />
            </View>
            <AppText variant="title2" rounded style={styles.name}>
              {person.name}
            </AppText>
            <AppText variant="subhead" tone="secondary" center style={styles.headline}>
              {person.headline}
            </AppText>
            <View style={styles.metaRow}>
              <View style={styles.metaItem}>
                <Ionicons name="business-outline" size={14} color={theme.textTertiary} />
                <AppText variant="footnote" tone="tertiary">
                  {person.company}
                </AppText>
              </View>
              <View style={styles.metaItem}>
                <Ionicons name="location-outline" size={14} color={theme.textTertiary} />
                <AppText variant="footnote" tone="tertiary">
                  {person.location}
                </AppText>
              </View>
            </View>
          </View>

          <Card padded style={[styles.reason, { backgroundColor: theme.primarySoft, borderColor: 'transparent' }]}>
            <View style={styles.reasonHead}>
              <Ionicons name="sparkles" size={16} color={theme.primary} />
              <AppText variant="caption" tone="primary">
                WHY YOU MATCH
              </AppText>
            </View>
            <AppText variant="body" style={styles.reasonBody}>
              {person.matchReason}. You share {pluralize(person.mutualConnections, 'mutual connection')}.
            </AppText>
          </Card>

          {relevance ? (
            <Card padded style={styles.section}>
              <AppText variant="headline" style={styles.sectionTitle}>
                Why you match
              </AppText>
              <PersonRelevanceRadar score={relevance} color={theme.primary} />
            </Card>
          ) : null}

          <OutlineSections
            experience={person.experience ?? []}
            expertise={person.expertise ?? []}
            linkedinUrl={person.linkedinUrl}
          />

          <View style={styles.section}>
            <AppText variant="headline" style={styles.sectionTitle}>
              Interests
            </AppText>
            <View style={styles.tags}>
              {person.interests.map((t) => (
                <Tag key={t} label={t} tone="primary" />
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <AppText variant="headline" style={styles.sectionTitle}>
              Networking for
            </AppText>
            <View style={styles.tags}>
              {person.openTo.map((t) => (
                <Tag key={t} label={t} tone="accent" />
              ))}
            </View>
          </View>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: theme.surface, borderTopColor: theme.border, paddingBottom: insets.bottom + Spacing.md },
        ]}>
        <View style={styles.messageBtn}>
          <Button
            label="Message"
            variant="secondary"
            icon="chatbubble-outline"
            onPress={() => router.push(`/chat/${person.id}` as Href)}
          />
        </View>
        <View style={styles.connectBtn}>
          <Button
            label={connectButton.label}
            icon={connectButton.icon}
            variant={linkSettled ? 'secondary' : 'primary'}
            disabled={linkSettled || link.status === 'checking'}
            onPress={onConnectPress}
          />
        </View>
      </View>

      {user ? (
        <ConnectIntroModal
          visible={introOpen}
          user={user}
          person={person}
          onClose={() => setIntroOpen(false)}
          onSend={sendRequest}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingBottom: Spacing.huge * 2 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.lg, padding: Spacing.xl },
  heroWrap: { height: 150 },
  hero: { ...Fill },
  navBar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: Spacing.lg },
  navBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.sm,
  },
  container: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.xl },
  identity: { alignItems: 'center', marginTop: -52 },
  matchWrap: { marginTop: Spacing.md },
  name: { marginTop: Spacing.sm },
  headline: { marginTop: Spacing.xs, maxWidth: 320 },
  metaRow: { flexDirection: 'row', gap: Spacing.lg, marginTop: Spacing.md, flexWrap: 'wrap', justifyContent: 'center' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  reason: { marginTop: Spacing.xxl, gap: Spacing.sm },
  reasonHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  reasonBody: { marginTop: 2 },
  section: { marginTop: Spacing.xxl },
  sectionTitle: { marginBottom: Spacing.md },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  footer: {
    flexDirection: 'row',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  messageBtn: { flex: 1 },
  connectBtn: { flex: 1.3 },
});
