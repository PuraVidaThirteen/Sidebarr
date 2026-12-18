import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LogoMark } from '@/components/brand/logo';
import { openSafetyMenu } from '@/components/safety/report-block';
import { Avatar } from '@/components/ui/avatar';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing, Type } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import type { GroupMessage, GroupThread } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { getGroupMessages, getGroupThread, sendGroupMessage, subscribeToGroup } from '@/services/data/groups';

export default function GroupChat() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [thread, setThread] = useState<GroupThread | null>(null);
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const listRef = useRef<FlatList<GroupMessage>>(null);

  useEffect(() => {
    let active = true;
    getGroupThread(id)
      .then((t) => active && setThread(t))
      .catch(() => {});
    getGroupMessages(id)
      .then((m) => active && setMessages(m))
      .catch(() => {});
    const unsubscribe = subscribeToGroup(id, (m) => {
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [id]);

  // senderId → display name / avatar, from members + the current user.
  const senders = useMemo(() => {
    const map = new Map<string, { name: string; avatar?: string | null }>();
    thread?.members.forEach((m) => map.set(m.id, { name: m.name, avatar: m.avatar }));
    if (user) map.set(user.id, { name: user.name, avatar: user.avatar });
    map.set('me', { name: user?.name ?? 'You', avatar: user?.avatar });
    return map;
  }, [thread, user]);

  const scrollToEnd = () => requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));

  const handleSend = async () => {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    const optimistic: GroupMessage = {
      id: `local-${Date.now()}`,
      threadId: id,
      senderId: user?.id ?? 'me',
      body,
      createdAt: new Date().toISOString(),
      mine: true,
    };
    setMessages((prev) => [...prev, optimistic]);
    scrollToEnd();
    try {
      setSendError(null);
      const saved = await sendGroupMessage(id, body);
      if (!saved) throw new Error('That message was not sent. Try again.');
      setMessages((prev) => prev.map((m) => (m.id === optimistic.id ? saved : m)));
    } catch (e) {
      // Not sent: take the bubble back out and return the text to the box.
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setDraft((current) => current || body);
      setSendError(e instanceof Error && e.message ? e.message : 'That message was not sent. Try again.');
    }
  };

  const memberCount = (thread?.members.length ?? 0) + 1;
  const avatars = thread?.members.slice(0, 4) ?? [];

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={theme.text} />
        </Pressable>
        <View style={styles.avatars}>
          {avatars.map((m, i) => (
            <View key={m.id} style={[styles.stackItem, { marginLeft: i === 0 ? 0 : -12, borderColor: theme.background }]}>
              <Avatar name={m.name} uri={m.avatar} size={30} />
            </View>
          ))}
        </View>
        <View style={styles.flex}>
          <View style={styles.titleRow}>
            {thread?.eventId ? <LogoMark size={22} /> : null}
            <AppText variant="headline" numberOfLines={1} style={styles.flex}>
              {thread?.title ?? 'Group'}
            </AppText>
          </View>
          <AppText variant="caption" tone="tertiary" numberOfLines={1}>
            {thread?.eventId ? 'Sidebarr' : `${memberCount} people`}
          </AppText>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={scrollToEnd}
          renderItem={({ item }) => {
            const sender = senders.get(item.senderId);
            return (
              <View style={[styles.bubbleRow, item.mine ? styles.rowMine : styles.rowTheirs]}>
                {!item.mine ? (
                  <View style={styles.senderAvatar}>
                    <Avatar name={sender?.name ?? 'Member'} uri={sender?.avatar} size={26} />
                  </View>
                ) : null}
                <View style={styles.bubbleCol}>
                  {!item.mine ? (
                    <AppText variant="caption" tone="tertiary" style={styles.senderName}>
                      {sender?.name ?? 'Member'}
                    </AppText>
                  ) : null}
                  <Pressable
                    disabled={item.mine}
                    onLongPress={() => {
                      if (item.mine) return;
                      openSafetyMenu({
                        name: sender?.name ?? 'Member',
                        userId: item.senderId,
                        targetType: 'message',
                        targetId: item.id,
                        onBlocked: () => setMessages((prev) => prev.filter((m) => m.senderId !== item.senderId)),
                      });
                    }}
                    style={[
                      styles.bubble,
                      item.mine
                        ? { backgroundColor: theme.primary, borderBottomRightRadius: Radius.sm }
                        : { backgroundColor: theme.surfaceSunken, borderBottomLeftRadius: Radius.sm },
                    ]}>
                    <AppText variant="body" color={item.mine ? theme.onPrimary : theme.text}>
                      {item.body}
                    </AppText>
                  </Pressable>
                </View>
              </View>
            );
          }}
        />

        {sendError ? (
          <AppText variant="footnote" tone="accent" style={styles.sendError}>
            {sendError}
          </AppText>
        ) : null}
        <View style={[styles.inputRow, { borderTopColor: theme.border, backgroundColor: theme.background }]}>
          <View style={[styles.inputWrap, { backgroundColor: theme.surfaceSunken }]}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Message the group…"
              placeholderTextColor={theme.textTertiary}
              style={[styles.input, { color: theme.text }]}
              multiline
            />
          </View>
          <Pressable
            onPress={handleSend}
            disabled={!draft.trim()}
            accessibilityLabel="Send"
            style={[styles.sendBtn, { backgroundColor: theme.primary, opacity: draft.trim() ? 1 : 0.4 }]}>
            <Ionicons name="arrow-up" size={22} color={theme.onPrimary} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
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
    paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatars: { flexDirection: 'row' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  stackItem: { borderRadius: 999, borderWidth: 2 },
  list: { padding: Spacing.lg, gap: Spacing.sm, flexGrow: 1 },
  sendError: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xs },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.xs },
  rowMine: { justifyContent: 'flex-end' },
  rowTheirs: { justifyContent: 'flex-start' },
  senderAvatar: { marginBottom: 2 },
  bubbleCol: { maxWidth: '76%' },
  senderName: { marginLeft: Spacing.sm, marginBottom: 2 },
  bubble: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: Radius.lg },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  inputWrap: {
    flex: 1,
    borderRadius: Radius.xl,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    justifyContent: 'center',
    minHeight: 44,
  },
  input: { fontSize: Type.body.fontSize, fontWeight: '500', padding: 0, maxHeight: 120 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
