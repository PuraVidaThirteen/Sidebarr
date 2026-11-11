import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import type { NetworkEvent } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';

function eventDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

/** Bottom sheet to pick an event (group invite, or leftover orbit events). */
export function EventPickerSheet({
  visible,
  events,
  title = 'Which event?',
  emptyLabel = 'No upcoming events to invite to yet.',
  onPick,
  onClose,
}: {
  visible: boolean;
  events: NetworkEvent[];
  title?: string;
  emptyLabel?: string;
  onPick: (e: NetworkEvent) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss" />
      <View style={[styles.sheet, { backgroundColor: theme.surfaceElevated, paddingBottom: insets.bottom + Spacing.lg }]}>
        <View style={[styles.grabber, { backgroundColor: theme.border }]} />
        <AppText variant="headline" style={styles.title}>
          {title}
        </AppText>
        <FlatList
          data={events}
          keyExtractor={(e) => e.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => onPick(item)}
              style={({ pressed }) => [styles.row, { borderColor: theme.border }, pressed && { opacity: 0.6 }]}>
              <Image source={{ uri: item.cover }} style={styles.thumb} contentFit="cover" />
              <View style={styles.flex}>
                <AppText variant="callout" numberOfLines={1}>
                  {item.title}
                </AppText>
                <AppText variant="footnote" tone="secondary" numberOfLines={1}>
                  {eventDate(item.startsAt)} · {item.city}
                </AppText>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textTertiary} />
            </Pressable>
          )}
          ListEmptyComponent={
            <AppText variant="subhead" tone="tertiary" center style={styles.empty}>
              {emptyLabel}
            </AppText>
          }
        />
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
    maxHeight: '70%',
  },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: Spacing.md },
  title: { marginBottom: Spacing.md },
  list: { gap: Spacing.sm, paddingBottom: Spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  thumb: { width: 48, height: 48, borderRadius: Radius.md, backgroundColor: '#0002' },
  flex: { flex: 1 },
  empty: { paddingVertical: Spacing.xxl },
});
