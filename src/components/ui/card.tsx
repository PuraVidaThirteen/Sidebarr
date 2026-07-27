import { Platform, Pressable, type PressableProps, StyleSheet, View, type ViewProps } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useScheme, useTheme } from '@/hooks/use-theme';

type BaseProps = {
  padded?: boolean;
  elevated?: boolean;
};

function useCardStyle(elevated?: boolean) {
  const theme = useTheme();
  const scheme = useScheme();
  return [
    {
      backgroundColor: theme.surface,
      borderColor: theme.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: Radius.lg,
    },
    elevated && scheme === 'light' ? styles.shadowLight : null,
    elevated && scheme === 'dark' ? styles.shadowDark : null,
  ];
}

export function Card({ padded, elevated, style, children, ...rest }: ViewProps & BaseProps) {
  const cardStyle = useCardStyle(elevated);
  return (
    <View style={[cardStyle, padded && styles.padded, style]} {...rest}>
      {children}
    </View>
  );
}

export function PressableCard({
  padded,
  elevated,
  style,
  children,
  ...rest
}: PressableProps & BaseProps) {
  const cardStyle = useCardStyle(elevated);
  return (
    <Pressable
      style={({ pressed }) => [
        cardStyle,
        padded && styles.padded,
        { opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] },
        typeof style === 'function' ? style({ pressed } as any) : style,
      ]}
      {...rest}>
      {children as any}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  padded: { padding: Spacing.lg },
  shadowLight: Platform.select({
    ios: { shadowColor: '#1B1B3A', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
    android: { elevation: 3 },
    default: {},
  })!,
  shadowDark: Platform.select({
    ios: { shadowColor: '#000000', shadowOpacity: 0.4, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
    android: { elevation: 4 },
    default: {},
  })!,
});
