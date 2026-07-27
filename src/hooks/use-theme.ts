import { Colors, type ThemeColors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export type ColorSchemeName = 'light' | 'dark';

/** Resolved color scheme, defaulting to light for `unspecified`. */
export function useScheme(): ColorSchemeName {
  const scheme = useColorScheme();
  return scheme === 'dark' ? 'dark' : 'light';
}

/** The active theme's color tokens. */
export function useTheme(): ThemeColors {
  return Colors[useScheme()];
}
