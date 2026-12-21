import { Ionicons } from '@expo/vector-icons';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ConnectionRow } from '@/components/connection-row';
import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { LoadError } from '@/components/ui/load-error';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import type { Connection } from '@/data/types';
import { useTabRoot } from '@/hooks/use-tab-root';
import { useTheme } from '@/hooks/use-theme';
import { getConnections, setConnectionStatus } from '@/services/data/connections';

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="title2" rounded>
        {value}
      </AppText>
      <AppText variant="caption" tone="secondary">
        {label}
      </AppText>
    </View>
  );
}

export default function Connections() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const [items, setItems] = useState<Connection[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const latestLoad = useRef(0);
  const scrollRef = useRef<ScrollView>(null);
  useTabRoot(scrollRef);

  // Refetch every time the tab gains focus, so connections made on Discover
  // show up when you switch back here (tab screens stay mounted).
  // A load that finishes after you leave the tab still applies; only a newer
  // load replaces it. (Dropping it left the spinner up until the next visit.)
  const load = useCallback(() => {
    const id = ++latestLoad.current;
    getConnections()
      .then((data) => {
        if (id !== latestLoad.current) return;
        setItems(data);
        setStatus('ready');
      })
      // Keep whatever loaded last; never swap in demo people.
      .catch(() => id === latestLoad.current && setStatus((prev) => (prev === 'ready' ? prev : 'failed')));
  }, []);

  useFocusEffect(load);

  const retry = () => {
    setStatus('loading');
    load();
  };

  const incoming = useMemo(() => items.filter((c) => c.status === 'incoming'), [items]);
  const pending = useMemo(() => items.filter((c) => c.status === 'pending'), [items]);
  const connected = useMemo(() => items.filter((c) => c.status === 'connected'), [items]);

  const accept = (id: string) => {
    setItems((prev) => prev.map((c) => (c.id === id ? { ...c, status: 'connected' } : c))); // optimistic
    setConnectionStatus(id, 'accepted').catch(() => {});
  };
  const remove = (id: string) => {
    setItems((prev) => prev.filter((c) => c.id !== id)); // optimistic
    setConnectionStatus(id, 'declined').catch(() => {});
  };

  return (
    <Screen scroll scrollRef={scrollRef}>
      <View style={styles.titleRow}>
        <AppText variant="title1" rounded style={styles.flex}>
          Relations
        </AppText>
        <Pressable
          onPress={() => router.push('/messages' as Href)}
          accessibilityLabel="Messages"
          style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="chatbubble-ellipses-outline" size={18} color={theme.text} />
        </Pressable>
        <Pressable onPress={() => router.push('/(app)/profile' as Href)} accessibilityLabel="Your profile" hitSlop={6}>
          <Avatar name={user?.name ?? 'You'} uri={user?.avatar} size={40} />
        </Pressable>
      </View>

      <Card padded elevated style={styles.stats}>
        <Stat value={status === 'ready' ? connected.length : '–'} label="Connections" />
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <Stat value={status === 'ready' ? incoming.length : '–'} label="Requests" />
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <Stat value={status === 'ready' ? pending.length : '–'} label="Pending" />
      </Card>

      <Pressable
        onPress={() => router.push('/invite-friends' as Href)}
        style={({ pressed }) => [
          styles.importRow,
          { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.8 : 1 },
        ]}
        accessibilityRole="button">
        <View style={[styles.importIcon, { backgroundColor: theme.primary }]}>
          <Ionicons name="person-add" size={20} color={theme.onPrimary} />
        </View>
        <View style={styles.importText}>
          <AppText variant="callout">Invite Friends</AppText>
          <AppText variant="footnote" tone="secondary">
            {Platform.OS === 'android' ? 'Type a number or email, or share a link' : 'Search your contacts, or type a number or email'}
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.textTertiary} />
      </Pressable>

      <Pressable
        onPress={() => router.push('/import-contacts' as Href)}
        style={({ pressed }) => [
          styles.importRow,
          { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.8 : 1 },
        ]}
        accessibilityRole="button">
        <View style={[styles.importIcon, { backgroundColor: '#0A66C2' }]}>
          <Ionicons name="logo-linkedin" size={20} color="#FFFFFF" />
        </View>
        <View style={styles.importText}>
          <AppText variant="callout">Import LinkedIn connections</AppText>
          <AppText variant="footnote" tone="secondary">
            Bring your network in from a LinkedIn export
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.textTertiary} />
      </Pressable>

      {incoming.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Requests" subtitle="People who want to connect with you" />
          <Card padded>
            {incoming.map((c, i) => (
              <View key={c.id}>
                {i > 0 ? <View style={[styles.rowDivider, { backgroundColor: theme.border }]} /> : null}
                <ConnectionRow
                  connection={c}
                  actions={[
                    { icon: 'checkmark', label: 'Accept', primary: true, onPress: () => accept(c.id) },
                    { icon: 'close', label: 'Ignore', onPress: () => remove(c.id) },
                  ]}
                />
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      {pending.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Pending" subtitle="Requests you've sent" />
          <Card padded>
            {pending.map((c, i) => (
              <View key={c.id}>
                {i > 0 ? <View style={[styles.rowDivider, { backgroundColor: theme.border }]} /> : null}
                <ConnectionRow
                  connection={c}
                  caption={c.lastActivity}
                  actions={[{ icon: 'time-outline', label: 'Waiting', onPress: () => {} }]}
                />
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title="Connected" subtitle={status === 'ready' ? `${connected.length} people in your network` : undefined} />
        <Card padded>
          {status === 'loading' ? (
            <ActivityIndicator color={theme.primary} />
          ) : status === 'failed' ? (
            <LoadError what="your network" onRetry={retry} />
          ) : connected.length === 0 ? (
            <AppText variant="subhead" tone="secondary" style={styles.emptyText}>
              Start connecting from the Discover tab to grow your network.
            </AppText>
          ) : (
            connected.map((c, i) => (
              <View key={c.id}>
                {i > 0 ? <View style={[styles.rowDivider, { backgroundColor: theme.border }]} /> : null}
                <ConnectionRow connection={c} caption={c.lastActivity} />
              </View>
            ))
          )}
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: Spacing.sm, marginBottom: Spacing.lg },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginTop: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  flex: { flex: 1 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  stats: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  divider: { width: StyleSheet.hairlineWidth, height: 36 },
  importRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginTop: Spacing.lg,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  importIcon: { width: 40, height: 40, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  importText: { flex: 1, gap: 1 },
  section: { marginTop: Spacing.xxl, gap: Spacing.md },
  rowDivider: { height: StyleSheet.hairlineWidth, marginLeft: 64 },
  emptyText: { paddingVertical: Spacing.sm },
});
