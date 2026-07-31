import { Ionicons } from '@expo/vector-icons';
import { type Href, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import type { AppNotification } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { getNotifications, markNotificationsRead } from '@/services/data/feed';
import { timeAgo } from '@/utils/format';

export default function Notifications() {
  const theme = useTheme();
  const router = useRouter();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getNotifications()
      .then((n) => active && setItems(n))
      .catch(() => {})
      .finally(() => active && setLoading(false));
    // Mark everything read when the screen opens.
    markNotificationsRead().catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={theme.text} />
        </Pressable>
        <AppText variant="title2" rounded style={styles.flex}>
          Notifications
        </AppText>
      </View>

      <FlatList
        data={items}
        keyExtractor={(n) => n.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={[styles.divider, { backgroundColor: theme.border }]} />}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => item.postId && router.push(`/post/${item.postId}` as Href)}
            style={({ pressed }) => [styles.row, !item.read && { backgroundColor: theme.primarySoft }, pressed && { opacity: 0.6 }]}>
            <Avatar name={item.actor.name} uri={item.actor.avatar} size={44} />
            <View style={styles.flex}>
              <AppText variant="subhead" numberOfLines={2}>
                <AppText variant="subhead" style={styles.bold}>
                  {item.actor.name}
                </AppText>{' '}
                commented on your post
              </AppText>
              {item.preview ? (
                <AppText variant="footnote" tone="secondary" numberOfLines={1} style={styles.preview}>
                  “{item.preview}”
                </AppText>
              ) : null}
            </View>
            <AppText variant="caption" tone="tertiary">
              {timeAgo(item.createdAt)}
            </AppText>
          </Pressable>
        )}
        ListEmptyComponent={
          loading ? (
            <View style={styles.empty}>
              <ActivityIndicator color={theme.primary} />
            </View>
          ) : (
            <View style={styles.empty}>
              <Ionicons name="notifications-outline" size={40} color={theme.textTertiary} />
              <AppText variant="headline" tone="secondary" center style={styles.emptyTitle}>
                No notifications yet
              </AppText>
              <AppText variant="footnote" tone="tertiary" center>
                You&apos;ll hear here when someone comments on your posts.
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    marginHorizontal: -Spacing.md,
    borderRadius: 12,
  },
  bold: { fontWeight: '700' },
  preview: { marginTop: 2 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 44 + Spacing.md },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, paddingTop: Spacing.huge * 2 },
  emptyTitle: { marginTop: Spacing.sm },
});
