import { type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { LogoMark } from '@/components/brand/logo';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Wide browsers only. The phone and a narrow window keep the app as it is. */
const DESKTOP_MIN_WIDTH = 960;
const APP_COLUMN_WIDTH = 420;

export function DesktopFrame({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();

  if (Platform.OS !== 'web' || width < DESKTOP_MIN_WIDTH) return children;

  return (
    <View style={[styles.desk, { width, height, backgroundColor: theme.surfaceSunken }]}>
      <View style={[styles.stage, { height }]}>
        <View style={styles.aside}>
          <LogoMark size={56} />
          <AppText variant="title1" rounded style={styles.name}>
            Sidebarr
          </AppText>
          <AppText variant="body" tone="secondary">
            People, events, and the conversations that grow your career.
          </AppText>
        </View>
        <View
          style={[
            styles.app,
            {
              height,
              backgroundColor: theme.background,
              borderColor: theme.border,
            },
          ]}>
          {children}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  desk: { alignItems: 'center' },
  stage: { width: '100%', maxWidth: 920, flexDirection: 'row', alignItems: 'stretch' },
  aside: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xxxl,
    paddingBottom: 120,
    gap: Spacing.md,
    maxWidth: 420,
  },
  name: { marginTop: Spacing.sm },
  app: {
    width: APP_COLUMN_WIDTH,
    overflow: 'hidden',
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
});
