import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

import { AppText } from '../ui/text';

/**
 * The Sidebarr mark: three nodes joined by links, evoking people connecting.
 * Drawn with plain views so it needs no SVG dependency.
 * The App Store icon is rasterized from this same layout.
 */
export function LogoMark({ size = 44 }: { size?: number }) {
  const theme = useTheme();
  const dot = size * 0.16;
  const line = { position: 'absolute' as const, backgroundColor: 'rgba(255,255,255,0.55)', height: 2 };

  return (
    <LinearGradient
      colors={[theme.gradientStart, theme.gradientEnd]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.mark, { width: size, height: size, borderRadius: size * 0.28 }]}>
      <View style={[line, { width: size * 0.4, top: size * 0.34, left: size * 0.3, transform: [{ rotate: '52deg' }] }]} />
      <View style={[line, { width: size * 0.4, top: size * 0.34, left: size * 0.3, transform: [{ rotate: '-52deg' }] }]} />
      <View style={[line, { width: size * 0.34, top: size * 0.66, left: size * 0.33 }]} />
      <View style={[styles.dot, { width: dot, height: dot, borderRadius: dot, top: size * 0.2, left: size * 0.42 }]} />
      <View style={[styles.dot, { width: dot, height: dot, borderRadius: dot, top: size * 0.58, left: size * 0.22 }]} />
      <View style={[styles.dot, { width: dot, height: dot, borderRadius: dot, top: size * 0.58, left: size * 0.62 }]} />
    </LinearGradient>
  );
}

export function Wordmark({ size = 44, showMark = true }: { size?: number; showMark?: boolean }) {
  return (
    <View style={styles.wordmark}>
      {showMark ? <LogoMark size={size} /> : null}
      <AppText variant="title2" rounded>
        Sidebarr
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', backgroundColor: '#FFFFFF' },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
