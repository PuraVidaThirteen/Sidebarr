import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AssemblyHeader } from '@/components/brand/assembly-header';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing, Type } from '@/constants/theme';
import type { NetworkEvent, Person, User } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { draftGroupInvite } from '@/services/matching/group-invite';

const MAX_LEN = 500;

/**
 * Reviews the AI-drafted group invite before it opens the chat: participants,
 * the event, and an editable message the user can tweak or regenerate.
 */
export function GroupInviteModal({
  visible,
  user,
  people,
  event,
  onClose,
  onStart,
}: {
  visible: boolean;
  user: User;
  people: Person[];
  event: NetworkEvent | null;
  onClose: () => void;
  /** Rejects with a readable error to keep the sheet open and show it. */
  onStart: (message: string) => Promise<void>;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [variant, setVariant] = useState(0);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setStarting(true);
    setError(null);
    try {
      await onStart(text.trim());
      onClose();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Could not start the group chat. Try again.');
    } finally {
      setStarting(false);
    }
  };

  const draftFresh = () => {
    if (!event) return;
    setError(null);
    setVariant(0);
    setText(draftGroupInvite(user, people, event, 0));
  };
  const regenerate = () => {
    if (!event) return;
    const next = variant + 1;
    setVariant(next);
    setText(draftGroupInvite(user, people, event, next));
  };

  if (!event) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} onShow={draftFresh}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss" />
        <View style={[styles.sheet, { backgroundColor: theme.surfaceElevated, paddingBottom: insets.bottom + Spacing.lg }]}>
          <View style={[styles.grabber, { backgroundColor: theme.border }]} />
          <AssemblyHeader compact />

          <View style={styles.head}>
            <View style={styles.flex}>
              <AppText variant="headline">Invite to {event.title}</AppText>
              <AppText variant="footnote" tone="secondary">
                Group chat with {people.length} {people.length === 1 ? 'person' : 'people'}
              </AppText>
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={theme.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.avatars}>
            {people.slice(0, 8).map((p, i) => (
              <View key={p.id} style={[styles.stackItem, { marginLeft: i === 0 ? 0 : -10, borderColor: theme.surfaceElevated }]}>
                <Avatar name={p.name} uri={p.avatar} size={32} />
              </View>
            ))}
            {people.length > 8 ? (
              <AppText variant="footnote" tone="tertiary" style={styles.moreCount}>
                +{people.length - 8}
              </AppText>
            ) : null}
          </View>

          <View style={[styles.aiNote, { backgroundColor: theme.primarySoft }]}>
            <Ionicons name="sparkles" size={14} color={theme.primary} />
            <AppText variant="footnote" tone="secondary" style={styles.flex}>
              AI-drafted from the event and who you picked — edit before you send.
            </AppText>
          </View>

          <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <TextInput
              value={text}
              onChangeText={(t) => setText(t.slice(0, MAX_LEN))}
              multiline
              placeholder="Write an invite…"
              placeholderTextColor={theme.textTertiary}
              style={[styles.input, { color: theme.text }]}
            />
          </View>

          {error ? (
            <AppText variant="footnote" tone="accent">
              {error}
            </AppText>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              onPress={regenerate}
              style={({ pressed }) => [styles.regen, { borderColor: theme.borderStrong }, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel="Regenerate invite">
              <Ionicons name="refresh" size={18} color={theme.primary} />
              <AppText variant="subhead" tone="primary">
                Regenerate
              </AppText>
            </Pressable>
            <View style={styles.startWrap}>
              <Button
                label="Start group chat"
                icon="chatbubbles"
                loading={starting}
                disabled={!text.trim() || people.length === 0 || starting}
                onPress={start}
              />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    gap: Spacing.lg,
  },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  flex: { flex: 1 },
  avatars: { flexDirection: 'row', alignItems: 'center' },
  stackItem: { borderRadius: 999, borderWidth: 2 },
  moreCount: { marginLeft: Spacing.sm },
  aiNote: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md, borderRadius: Radius.md },
  inputWrap: { borderRadius: Radius.lg, borderWidth: 1.5, padding: Spacing.md, minHeight: 130 },
  input: {
    flex: 1,
    fontSize: Type.body.fontSize,
    lineHeight: Type.body.lineHeight,
    fontWeight: '500',
    textAlignVertical: 'top',
    minHeight: 96,
    padding: 0,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  regen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    height: 54,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  startWrap: { flex: 1 },
});
