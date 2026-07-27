import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing, Type } from '@/constants/theme';
import type { Person, User } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { draftIntro } from '@/services/matching/intro';

const MAX_LEN = 300;

/**
 * Connect flow: shows an AI-drafted intro the user can edit (or regenerate)
 * before it's sent with the connection request.
 */
export function ConnectIntroModal({
  visible,
  user,
  person,
  onClose,
  onSend,
}: {
  visible: boolean;
  user: User;
  person: Person | null;
  onClose: () => void;
  onSend: (message: string) => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [variant, setVariant] = useState(0);

  // Draft a fresh intro each time the sheet appears (onShow is an event, so it
  // avoids the "setState in effect" cascade).
  const draftFresh = () => {
    if (!person) return;
    setVariant(0);
    setText(draftIntro(user, person, 0));
  };

  if (!person) return null;

  const regenerate = () => {
    const next = variant + 1;
    setVariant(next);
    setText(draftIntro(user, person, next));
  };

  const send = () => {
    onSend(text.trim());
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} onShow={draftFresh}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss" />
        <View style={[styles.sheet, { backgroundColor: theme.surfaceElevated, paddingBottom: insets.bottom + Spacing.lg }]}>
          <View style={[styles.grabber, { backgroundColor: theme.border }]} />

          <View style={styles.head}>
            <Avatar name={person.name} uri={person.avatar} size={44} />
            <View style={styles.flex}>
              <AppText variant="headline" numberOfLines={1}>
                Introduce yourself
              </AppText>
              <AppText variant="footnote" tone="secondary" numberOfLines={1}>
                to {person.name}
              </AppText>
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={theme.textSecondary} />
            </Pressable>
          </View>

          <View style={[styles.aiNote, { backgroundColor: theme.primarySoft }]}>
            <Ionicons name="sparkles" size={14} color={theme.primary} />
            <AppText variant="footnote" tone="secondary" style={styles.flex}>
              AI-drafted from what you have in common — edit anything before sending.
            </AppText>
          </View>

          <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <TextInput
              value={text}
              onChangeText={(t) => setText(t.slice(0, MAX_LEN))}
              multiline
              placeholder="Write a short intro…"
              placeholderTextColor={theme.textTertiary}
              style={[styles.input, { color: theme.text }]}
              autoFocus={false}
            />
            <AppText variant="caption" tone="tertiary" style={styles.counter}>
              {text.length}/{MAX_LEN}
            </AppText>
          </View>

          <View style={styles.actions}>
            <Pressable
              onPress={regenerate}
              style={({ pressed }) => [
                styles.regen,
                { borderColor: theme.borderStrong },
                pressed && { opacity: 0.6 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Regenerate intro">
              <Ionicons name="refresh" size={18} color={theme.primary} />
              <AppText variant="subhead" tone="primary">
                Regenerate
              </AppText>
            </Pressable>
            <View style={styles.sendWrap}>
              <Button label="Send request" icon="send" disabled={!text.trim()} onPress={send} />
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
  aiNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.md,
  },
  inputWrap: {
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    padding: Spacing.md,
    minHeight: 130,
  },
  input: {
    flex: 1,
    fontSize: Type.body.fontSize,
    lineHeight: Type.body.lineHeight,
    fontWeight: '500',
    textAlignVertical: 'top',
    minHeight: 96,
    padding: 0,
  },
  counter: { alignSelf: 'flex-end', marginTop: Spacing.xs },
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
  sendWrap: { flex: 1 },
});
