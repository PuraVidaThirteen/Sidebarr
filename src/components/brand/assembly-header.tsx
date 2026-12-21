import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import { LogoMark } from '@/components/brand/logo';
import { AppText } from '@/components/ui/text';
import { Fill, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type AssemblyHeaderVariant = 'hero' | 'compact' | 'cover';

/**
 * Branded lockup for Assembly gatherings: Sidebarr mark + wordmark.
 * `cover` fills an event hero; `compact` sits in a nav bar; `hero` is the compose card.
 */
export function AssemblyHeader({
  compact = false,
  variant,
}: {
  compact?: boolean;
  variant?: AssemblyHeaderVariant;
}) {
  const theme = useTheme();
  const mode: AssemblyHeaderVariant = variant ?? (compact ? 'compact' : 'hero');
  const mark = mode === 'cover' ? 64 : mode === 'hero' ? 40 : 28;

  const lockup =
    mode === 'cover' ? (
      <View style={styles.coverLockup}>
        <LogoMark size={mark} />
        <View style={styles.coverCopy}>
          <AppText variant="caption" color="rgba(255,255,255,0.78)" rounded center>
            SIDEBARR
          </AppText>
          <AppText variant="title1" color="#FFFFFF" rounded center>
            Sidebarr
          </AppText>
          <AppText variant="footnote" color="rgba(255,255,255,0.86)" center>
            Put a room together in one sentence.
          </AppText>
        </View>
      </View>
    ) : (
      <View style={[styles.lockup, mode !== 'hero' && styles.lockupCompact]}>
        <LogoMark size={mark} />
        <View style={styles.copy}>
          <AppText variant="caption" color="rgba(255,255,255,0.78)" rounded>
            SIDEBARR
          </AppText>
          <AppText
            variant={mode === 'compact' ? 'headline' : 'title2'}
            color="#FFFFFF"
            rounded
            numberOfLines={1}>
            Sidebarr
          </AppText>
          {mode === 'hero' ? (
            <AppText variant="footnote" color="rgba(255,255,255,0.86)">
              Put a room together in one sentence.
            </AppText>
          ) : null}
        </View>
      </View>
    );

  if (mode === 'compact') {
    return (
      <LinearGradient
        colors={[theme.gradientStart, theme.gradientEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.compact}>
        {lockup}
      </LinearGradient>
    );
  }

  if (mode === 'cover') {
    return (
      <LinearGradient
        colors={[theme.gradientStart, theme.gradientEnd]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.cover}>
        {lockup}
      </LinearGradient>
    );
  }

  return (
    <LinearGradient
      colors={[theme.gradientStart, theme.gradientEnd]}
      start={{ x: 0.05, y: 0 }}
      end={{ x: 0.95, y: 1 }}
      style={styles.hero}>
      {lockup}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: Radius.xl,
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
  },
  compact: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.pill,
    paddingVertical: 4,
    paddingHorizontal: 4,
    paddingRight: Spacing.md,
  },
  cover: { ...Fill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl },
  coverLockup: { alignItems: 'center', gap: Spacing.md },
  coverCopy: { alignItems: 'center', gap: 2 },
  lockup: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  lockupCompact: { gap: Spacing.sm },
  copy: { gap: 1, flexShrink: 1 },
});
