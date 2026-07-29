import { Ionicons } from '@expo/vector-icons';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import type { Person } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { getMyGroupThreads, type GroupSummary } from '@/services/data/groups';
import { getConversations } from '@/services/data/messages';

type InboxItem =
  | { kind: 'dm'; id: string; person: Person; lastMessage: string; lastAt: string; unread: number }
  | { kind: 'group'; id: string; title: string; members: GroupSummary['members']; lastMessage: string; lastAt: string };

export default function Messages() {
  const theme = useTheme();
  const router = useRouter();

  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Refetch on focus so a group you just started shows up here immediately.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getConversations().catch(() => []), getMyGroupThreads().catch(() => [])])
        .then(([dms, groups]) => {
          if (!active) return;
          const merged: InboxItem[] = [
            ...dms.map((c) => ({ kind: 'dm' as const, id: c.person.id, ...c })),
            ...groups.map((g) => ({
              kind: 'group' as const,
              id: g.id,
              title: g.title,
              members: g.members,
              lastMessage: g.lastMessage,
              lastAt: g.lastAt,
            })),
          ].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
          setItems(merged);
        })
        .finally(() => active && setLoading(false));
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={theme.text} />
        </Pressable>
        <AppText variant="title2" rounded style={styles.flex}>
          Messages
        </AppText>
      </View>

      <FlatList
        data={items}
        keyExtractor={(i) => `${i.kind}-${i.id}`}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={[styles.divider, { backgroundColor: theme.border }]} />}
        renderItem={({ item }) =>
          item.kind === 'dm' ? (
            <Pressable
              onPress={() => router.push(`/chat/${item.person.id}` as Href)}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
              <Avatar name={item.person.name} uri={item.person.avatar} size={52} />
              <View style={styles.flex}>
                <AppText variant="headline" numberOfLines={1}>
                  {item.person.name}
                </AppText>
                <AppText
                  variant="footnote"
                  tone={item.unread > 0 ? 'default' : 'secondary'}
                  numberOfLines={1}
                  style={styles.preview}>
                  {item.lastMessage}
                </AppText>
              </View>
              {item.unread > 0 ? <View style={[styles.dot, { backgroundColor: theme.primary }]} /> : null}
            </Pressable>
          ) : (
            <Pressable
              onPress={() => router.push(`/group/${item.id}` as Href)}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
              <View
                style={[
                  styles.groupAvatars,
                  { width: 38 + (Math.max(Math.min(item.members.length, 3), 1) - 1) * 22 },
                ]}>
                {item.members.slice(0, 3).map((m, idx) => (
                  <View
                    key={m.id}
                    style={[styles.stackItem, { marginLeft: idx === 0 ? 0 : -16, borderColor: theme.background }]}>
                    <Avatar name={m.name} uri={m.avatar} size={34} />
                  </View>
                ))}
              </View>
              <View style={styles.flex}>
                <View style={styles.groupTitleRow}>
                  <Ionicons name="people" size={14} color={theme.textSecondary} />
                  <AppText variant="headline" numberOfLines={1} style={styles.flex}>
                    {item.title}
                  </AppText>
                </View>
                <AppText variant="footnote" tone="secondary" numberOfLines={1} style={styles.preview}>
                  {item.lastMessage}
                </AppText>
              </View>
            </Pressable>
          )
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.empty}>
              <ActivityIndicator color={theme.primary} />
            </View>
          ) : (
            <View style={styles.empty}>
              <Ionicons name="chatbubbles-outline" size={40} color={theme.textTertiary} />
              <AppText variant="headline" tone="secondary" center style={styles.emptyTitle}>
                No messages yet
              </AppText>
              <AppText variant="footnote" tone="tertiary" center style={styles.emptySub}>
                Start a conversation from someone&apos;s profile, or invite people to an event from the Network map.
              </AppText>
            </View>
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  list: { flexGrow: 1, paddingHorizontal: Spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  preview: { marginTop: 2 },
  groupAvatars: { flexDirection: 'row', justifyContent: 'flex-start' },
  stackItem: { borderRadius: 999, borderWidth: 2 },
  groupTitleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 52 + Spacing.md },
  dot: { width: 10, height: 10, borderRadius: 5 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, paddingTop: Spacing.huge * 2 },
  emptyTitle: { marginTop: Spacing.sm },
  emptySub: { maxWidth: 260 },
});
