import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { openSafetyMenu, SafetyButton } from '@/components/safety/report-block';
import { Avatar } from '@/components/ui/avatar';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing, Type } from '@/constants/theme';
import type { Person } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import {
  type ChatMessage,
  getMessages,
  markConversationRead,
  sendMessage,
  subscribeToConversation,
} from '@/services/data/messages';
import { getPersonById } from '@/services/data/people';

export default function Chat() {
  const theme = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [person, setPerson] = useState<Person | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const listRef = useRef<FlatList<ChatMessage>>(null);

  useEffect(() => {
    let active = true;
    getPersonById(id)
      .then((p) => active && setPerson(p))
      .catch(() => {});
    getMessages(id)
      .then((m) => active && setMessages(m))
      .catch(() => {});
    markConversationRead(id).catch(() => {});

    const unsubscribe = subscribeToConversation(id, (m) => {
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [id]);

  const scrollToEnd = () => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  };

  const handleSend = async () => {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    const optimistic: ChatMessage = {
      id: `local-${Date.now()}`,
      senderId: 'me',
      recipientId: id,
      body,
      createdAt: new Date().toISOString(),
      mine: true,
    };
    setMessages((prev) => [...prev, optimistic]);
    scrollToEnd();
    try {
      const saved = await sendMessage(id, body);
      if (saved) {
        setMessages((prev) => prev.map((m) => (m.id === optimistic.id ? saved : m)));
      }
    } catch {
      // leave the optimistic bubble in place; a retry would re-send
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={theme.text} />
        </Pressable>
        <Avatar name={person?.name ?? 'Member'} uri={person?.avatar} size={34} />
        <AppText variant="headline" numberOfLines={1} style={styles.flex}>
          {person?.name ?? 'Message'}
        </AppText>
        {person ? (
          <SafetyButton
            color={theme.textSecondary}
            target={{
              name: person.name,
              userId: person.id,
              targetType: 'profile',
              targetId: person.id,
              onBlocked: () => router.back(),
            }}
          />
        ) : null}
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
          renderItem={({ item }) => (
            <Pressable
              disabled={item.mine || !person}
              onLongPress={() => {
                if (!person || item.mine) return;
                openSafetyMenu({
                  name: person.name,
                  userId: person.id,
                  targetType: 'message',
                  targetId: item.id,
                  onBlocked: () => router.back(),
                });
              }}
              style={[styles.bubbleRow, item.mine ? styles.rowMine : styles.rowTheirs]}>
              <View
                style={[
                  styles.bubble,
                  item.mine
                    ? { backgroundColor: theme.primary, borderBottomRightRadius: Radius.sm }
                    : { backgroundColor: theme.surfaceSunken, borderBottomLeftRadius: Radius.sm },
                ]}>
                <AppText variant="body" color={item.mine ? theme.onPrimary : theme.text}>
                  {item.body}
                </AppText>
              </View>
            </Pressable>
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <AppText variant="title3" rounded tone="secondary">
                Say hello 👋
              </AppText>
              <AppText variant="footnote" tone="tertiary" center style={styles.emptySub}>
                This is the start of your conversation.
              </AppText>
            </View>
          }
        />

        <View style={[styles.inputRow, { borderTopColor: theme.border, backgroundColor: theme.background }]}>
          <View style={[styles.inputWrap, { backgroundColor: theme.surfaceSunken }]}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Message…"
              placeholderTextColor={theme.textTertiary}
              style={[styles.input, { color: theme.text }]}
              multiline
              onSubmitEditing={handleSend}
              returnKeyType="send"
            />
          </View>
          <Pressable
            onPress={handleSend}
            disabled={!draft.trim()}
            accessibilityLabel="Send"
            style={[
              styles.sendBtn,
              { backgroundColor: theme.primary, opacity: draft.trim() ? 1 : 0.4 },
            ]}>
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
  list: { padding: Spacing.lg, gap: Spacing.sm, flexGrow: 1 },
  bubbleRow: { flexDirection: 'row' },
  rowMine: { justifyContent: 'flex-end' },
  rowTheirs: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '78%',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.lg,
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.xs },
  emptySub: { maxWidth: 240 },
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
  input: {
    fontSize: Type.body.fontSize,
    fontWeight: '500',
    padding: 0,
    maxHeight: 120,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
