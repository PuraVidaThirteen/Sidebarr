import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { REPORT_REASONS } from '@/services/safety/moderation';

type Request = { name: string; onPick: (reason: string) => void };

let current: Request | null = null;
const listeners = new Set<(request: Request | null) => void>();

function publish(request: Request | null) {
  current = request;
  for (const listener of listeners) listener(request);
}

/**
 * Asks why someone is reporting. A sheet, not an Alert: Android alerts show
 * at most three buttons, and there are more reasons than that.
 */
export function askReportReason(name: string, onPick: (reason: string) => void) {
  publish({ name, onPick });
}

/** Mount once near the root so askReportReason works from any screen. */
export function ReportReasonSheetHost() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [request, setRequest] = useState<Request | null>(current);

  useEffect(() => {
    listeners.add(setRequest);
    return () => {
      listeners.delete(setRequest);
    };
  }, []);

  const close = () => publish(null);

  return (
    <Modal visible={!!request} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Cancel report" />
      <View style={[styles.sheet, { backgroundColor: theme.surfaceElevated, paddingBottom: insets.bottom + Spacing.lg }]}>
        <View style={[styles.grabber, { backgroundColor: theme.border }]} />
        <AppText variant="headline">{request ? `Report ${request.name}` : 'Report'}</AppText>
        <AppText variant="subhead" tone="secondary" style={styles.subtitle}>
          Why are you reporting this?
        </AppText>
        {REPORT_REASONS.map((reason) => (
          <Pressable
            key={reason}
            accessibilityRole="button"
            onPress={() => {
              const pick = request?.onPick;
              close();
              pick?.(reason);
            }}
            style={({ pressed }) => [styles.row, { borderColor: theme.border }, pressed && { opacity: 0.6 }]}>
            <AppText variant="callout" style={styles.flex}>
              {reason}
            </AppText>
            <Ionicons name="chevron-forward" size={18} color={theme.textTertiary} />
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" onPress={close} style={styles.cancel}>
          <AppText variant="callout" tone="secondary" center>
            Cancel
          </AppText>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    gap: Spacing.sm,
  },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: Spacing.sm },
  subtitle: { marginBottom: Spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  flex: { flex: 1 },
  cancel: { paddingVertical: Spacing.md, marginTop: Spacing.xs },
});
