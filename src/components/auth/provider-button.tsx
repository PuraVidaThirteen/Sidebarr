import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import { useScheme, useTheme } from '@/hooks/use-theme';

export type ProviderButtonProps = {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  /** Visual treatment. `solid` fills with `accentColor`, `surface` is bordered. */
  variant?: 'surface' | 'solid';
  /** Icon tint for surface variant, or fill color for solid variant. */
  accentColor?: string;
  loading?: boolean;
  disabled?: boolean;
};

export function ProviderButton({
  label,
  icon,
  onPress,
  variant = 'surface',
  accentColor,
  loading,
  disabled,
}: ProviderButtonProps) {
  const theme = useTheme();
  const scheme = useScheme();

  const solid = variant === 'solid';
  const fill = solid ? (accentColor ?? (scheme === 'dark' ? '#FFFFFF' : '#000000')) : theme.surface;
  const fg = solid ? (scheme === 'dark' ? '#000000' : '#FFFFFF') : theme.text;
  const iconColor = solid ? fg : (accentColor ?? theme.text);
  const isDisabled = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: fill,
          borderColor: solid ? 'transparent' : theme.borderStrong,
          borderWidth: solid ? 0 : StyleSheet.hairlineWidth * 2,
          opacity: isDisabled ? 0.55 : pressed ? 0.9 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.985 : 1 }],
        },
      ]}>
      <View style={styles.iconWrap}>
        {loading ? (
          <ActivityIndicator size="small" color={iconColor} />
        ) : (
          <Ionicons name={icon} size={22} color={iconColor} />
        )}
      </View>
      <AppText variant="headline" color={fg} style={styles.label}>
        {label}
      </AppText>
      {/* spacer to keep the label optically centered against the leading icon */}
      <View style={styles.iconWrap} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    height: 54,
    borderRadius: Radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
  },
  iconWrap: { width: 26, alignItems: 'center', justifyContent: 'center' },
  label: {
    flex: 1,
    textAlign: 'center',
    ...Platform.select({ default: {} }),
  },
});
