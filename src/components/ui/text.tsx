import { forwardRef } from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { FontFamily, Type, type TypeVariant } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Tone = 'default' | 'secondary' | 'tertiary' | 'primary' | 'accent' | 'onPrimary' | 'inverse';

export type AppTextProps = RNTextProps & {
  variant?: TypeVariant;
  tone?: Tone;
  color?: string;
  center?: boolean;
  rounded?: boolean;
};

export const AppText = forwardRef<RNText, AppTextProps>(function AppText(
  { variant = 'body', tone = 'default', color, center, rounded, style, ...rest },
  ref,
) {
  const theme = useTheme();
  const spec = Type[variant];

  const toneColor: Record<Tone, string> = {
    default: theme.text,
    secondary: theme.textSecondary,
    tertiary: theme.textTertiary,
    primary: theme.primary,
    accent: theme.accent,
    onPrimary: theme.onPrimary,
    inverse: '#FFFFFF',
  };

  return (
    <RNText
      ref={ref}
      style={[
        {
          fontSize: spec.fontSize,
          lineHeight: spec.lineHeight,
          fontWeight: spec.fontWeight,
          fontFamily: rounded ? FontFamily.rounded : FontFamily.sans,
          color: color ?? toneColor[tone],
        },
        center && { textAlign: 'center' },
        style,
      ]}
      {...rest}
    />
  );
});
