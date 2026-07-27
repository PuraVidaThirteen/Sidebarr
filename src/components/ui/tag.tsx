import { Pressable, StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { AppText } from './text';

export type TagProps = {
  label: string;
  selected?: boolean;
  tone?: 'neutral' | 'primary' | 'accent';
  onPress?: () => void;
};

export function Tag({ label, selected, tone = 'neutral', onPress }: TagProps) {
  const theme = useTheme();

  const bg = selected
    ? theme.primary
    : tone === 'primary'
      ? theme.primarySoft
      : tone === 'accent'
        ? theme.accentSoft
        : theme.surfaceSunken;

  const fg = selected
    ? theme.onPrimary
    : tone === 'primary'
      ? theme.primary
      : tone === 'accent'
        ? theme.accent
        : theme.textSecondary;

  const content = (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      <AppText variant="caption" color={fg}>
        {label}
      </AppText>
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tag: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    alignSelf: 'flex-start',
  },
});
