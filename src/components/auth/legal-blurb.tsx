import { Link } from 'expo-router';
import { StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';

export function LegalBlurb() {
  return (
    <AppText variant="footnote" tone="tertiary" center style={styles.legal}>
      By continuing you agree to our{' '}
      <Link href="/legal/terms" asChild>
        <AppText variant="footnote" tone="primary" accessibilityRole="link">
          Terms
        </AppText>
      </Link>{' '}
      and{' '}
      <Link href="/legal/privacy" asChild>
        <AppText variant="footnote" tone="primary" accessibilityRole="link">
          Privacy Policy
        </AppText>
      </Link>
      .
    </AppText>
  );
}

const styles = StyleSheet.create({
  legal: { marginTop: Spacing.xs, paddingHorizontal: Spacing.xl },
});
