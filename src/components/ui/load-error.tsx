import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Button } from './button';
import { AppText } from './text';

/** Shown when a list could not load and there is nothing real to show instead. */
export function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.wrap}>
      <Ionicons name="cloud-offline-outline" size={44} color={theme.textTertiary} />
      <AppText variant="subhead" tone="secondary" center>
        {`We couldn't load ${what}. Check your connection and try again. If it keeps happening, sign out and back in.`}
      </AppText>
      <Button label="Try again" variant="secondary" size="md" icon="refresh" fullWidth={false} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: Spacing.md, padding: Spacing.xl },
});
