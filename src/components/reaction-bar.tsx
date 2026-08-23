import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/text';
import { Fill, Radius, Spacing } from '@/constants/theme';
import { REACTIONS, reactionTotal, type ReactionDef, type ReactionKey } from '@/data/reactions';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  counts: Record<ReactionKey, number>;
  mine: ReactionKey[];
  onToggle: (key: ReactionKey) => void;
  /** Slightly larger chips on the post-detail screen. */
  size?: 'sm' | 'md';
};

function Glyph({ def, size }: { def: ReactionDef; size: number }) {
  const Sticker = def.Sticker;
  if (Sticker) return <Sticker size={size} />;
  return <AppText style={{ fontSize: size, lineHeight: size + 4 }}>{def.emoji}</AppText>;
}

export function ReactionBar({ counts, mine, onToggle, size = 'sm' }: Props) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const compact = size === 'sm';
  const glyph = compact ? 16 : 20;
  const total = reactionTotal(counts);
  const used = REACTIONS.filter((r) => (counts[r.key] ?? 0) > 0);
  const current = REACTIONS.find((r) => mine.includes(r.key)) ?? REACTIONS[0];
  const reacted = mine.length > 0;

  const pick = (key: ReactionKey) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    onToggle(key);
    setOpen(false);
  };

  return (
    <View style={styles.row}>
      {used.length > 0 ? (
        <View style={styles.summary} accessibilityLabel={`${total} reactions`}>
          <View style={styles.stack}>
            {used.slice(0, 3).map((r, i) => (
              <View
                key={r.key}
                style={[
                  styles.stackDot,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.surface,
                    marginLeft: i === 0 ? 0 : -6,
                    zIndex: 3 - i,
                  },
                ]}>
                <Glyph def={r} size={compact ? 13 : 15} />
              </View>
            ))}
          </View>
          <AppText variant="caption" tone="secondary" style={styles.total}>
            {total}
          </AppText>
        </View>
      ) : null}

      <Pressable
        onPress={(e) => {
          (e as { stopPropagation?: () => void }).stopPropagation?.();
          setOpen(true);
        }}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={reacted ? `Change reaction, currently ${current.label}` : 'Add a reaction'}
        style={[
          styles.trigger,
          compact ? styles.triggerSm : styles.triggerMd,
          {
            backgroundColor: reacted ? theme.primarySoft : theme.surfaceSunken,
            borderColor: reacted ? theme.primary : 'transparent',
          },
        ]}>
        <Glyph def={current} size={glyph} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.modalRoot} pointerEvents="box-none">
          <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Dismiss reactions" />
          <View style={[styles.tray, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            {REACTIONS.map((r) => {
              const on = mine.includes(r.key);
              return (
                <Pressable
                  key={r.key}
                  onPress={() => pick(r.key)}
                  accessibilityRole="button"
                  accessibilityLabel={on ? `Remove ${r.label}` : r.label}
                  accessibilityState={{ selected: on }}
                  style={[styles.pick, on && { backgroundColor: theme.primarySoft }]}>
                  <Glyph def={r} size={28} />
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stack: { flexDirection: 'row', alignItems: 'center' },
  stackDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  total: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  trigger: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  triggerSm: { width: 28, height: 28 },
  triggerMd: { width: 34, height: 34 },
  modalRoot: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Spacing.xl },
  backdrop: {
    ...Fill,
    backgroundColor: 'rgba(12, 14, 20, 0.4)',
  },
  tray: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    gap: 2,
    maxWidth: '100%',
  },
  pick: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
});
