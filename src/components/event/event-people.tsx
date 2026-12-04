import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ConnectIntroModal } from '@/components/connect-intro-modal';
import { Avatar } from '@/components/ui/avatar';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import type { Person } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { getEventPeople, type EventPeople as EventPeopleData } from '@/services/data/event-people';
import { sendConnectionRequest } from '@/services/data/people';
import { rankPeople } from '@/services/matching';

const MAX_SHOWN = 6;

function Row({
  person,
  onPress,
  trailing,
}: {
  person: Person;
  onPress: () => void;
  trailing?: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <Pressable
      style={[styles.row, { borderBottomColor: theme.border }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={person.name}>
      <Avatar name={person.name} uri={person.avatar} size={44} />
      <View style={styles.rowBody}>
        <AppText variant="callout" numberOfLines={1}>
          {person.name}
        </AppText>
        <AppText variant="footnote" tone="secondary" numberOfLines={1}>
          {person.matchReason || person.headline || 'Also going'}
        </AppText>
      </View>
      {trailing}
    </Pressable>
  );
}

/** Attendee intelligence: who to reconnect with, and new people worth meeting. */
export function EventPeople({ eventId }: { eventId: string }) {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();

  const [data, setData] = useState<EventPeopleData | null>(null);
  const [connectTarget, setConnectTarget] = useState<Person | null>(null);
  const [requested, setRequested] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    getEventPeople(eventId)
      .then((result) => active && setData(result))
      .catch(() => active && setData({ reconnect: [], discover: [] }));
    return () => {
      active = false;
    };
  }, [eventId]);

  const reconnect = useMemo(() => (data?.reconnect ?? []).slice(0, MAX_SHOWN), [data]);
  const discover = useMemo(() => {
    const list = data?.discover ?? [];
    const ranked = user ? rankPeople(user, list) : list;
    return ranked.slice(0, MAX_SHOWN);
  }, [data, user]);

  if (!data || (reconnect.length === 0 && discover.length === 0)) return null;

  const sendRequest = (person: Person, message: string) => {
    setRequested((prev) => new Set(prev).add(person.id));
    sendConnectionRequest(person.id, message).catch(() => {
      setRequested((prev) => {
        const next = new Set(prev);
        next.delete(person.id);
        return next;
      });
    });
  };

  return (
    <View style={styles.wrap}>
      {reconnect.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="headline">Reconnect with</AppText>
          <AppText variant="footnote" tone="secondary" style={styles.sub}>
            People you know who are going. Say hi in person.
          </AppText>
          <View style={styles.list}>
            {reconnect.map((person) => (
              <Row
                key={person.id}
                person={person}
                onPress={() => router.push(`/person/${person.id}`)}
                trailing={
                  <View style={[styles.badge, { backgroundColor: theme.successSoft }]}>
                    <Ionicons name="checkmark" size={13} color={theme.success} />
                    <AppText variant="caption" color={theme.success}>
                      Connected
                    </AppText>
                  </View>
                }
              />
            ))}
          </View>
        </View>
      ) : null}

      {discover.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="headline">Meet someone new</AppText>
          <AppText variant="footnote" tone="secondary" style={styles.sub}>
            Going to this event and a strong fit for you.
          </AppText>
          <View style={styles.list}>
            {discover.map((person) => {
              const sent = requested.has(person.id);
              return (
                <Row
                  key={person.id}
                  person={person}
                  onPress={() => router.push(`/person/${person.id}`)}
                  trailing={
                    sent ? (
                      <AppText variant="caption" tone="secondary">
                        Requested
                      </AppText>
                    ) : (
                      <Pressable
                        onPress={() => setConnectTarget(person)}
                        accessibilityRole="button"
                        accessibilityLabel={`Connect with ${person.name}`}
                        style={({ pressed }) => [
                          styles.connectBtn,
                          { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
                        ]}>
                        <Ionicons name="person-add" size={14} color={theme.onPrimary} />
                        <AppText variant="caption" color={theme.onPrimary}>
                          Connect
                        </AppText>
                      </Pressable>
                    )
                  }
                />
              );
            })}
          </View>
        </View>
      ) : null}

      {user ? (
        <ConnectIntroModal
          visible={!!connectTarget}
          user={user}
          person={connectTarget}
          onClose={() => setConnectTarget(null)}
          onSend={(message) => connectTarget && sendRequest(connectTarget, message)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.xl },
  section: { gap: 2 },
  sub: { marginBottom: Spacing.xs },
  list: { marginTop: Spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowBody: { flex: 1 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  connectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
  },
});
