import { Ionicons } from '@expo/vector-icons';
import { type Href, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import type { Person } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { getConversations } from '@/services/data/messages';

type Conversation = { person: Person; lastMessage: string; lastAt: string; unread: number };

export default function Messages() {
  const theme = useTheme();
  const router = useRouter();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getConversations()
      .then((c) => active && setConversations(c))
      .catch(() => {})
      .finally(() => active && setLoading(false));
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
          Messages
        </AppText>
      </View>

      <FlatList
        data={conversations}
        keyExtractor={(c) => c.person.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => (
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
        )}
        renderItem={({ item }) => (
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
        )}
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
                Start a conversation from someone&apos;s profile.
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
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 52 + Spacing.md },
  dot: { width: 10, height: 10, borderRadius: 5 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, paddingTop: Spacing.huge * 2 },
  emptyTitle: { marginTop: Spacing.sm },
  emptySub: { maxWidth: 260 },
});
