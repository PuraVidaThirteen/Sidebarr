import { Ionicons } from '@expo/vector-icons';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProblemBoard } from '@/components/network/problem-board';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { useTheme } from '@/hooks/use-theme';

function one(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() ?? '';
}

/** A subject board when that constellation is not on the viewer's map. */
export default function ProblemsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ subject?: string }>();
  const subject = one(params.subject);

  if (!user) return null;

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <SafeAreaView edges={['top']} style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={theme.text} />
        </Pressable>
        <View style={styles.flex}>
          <AppText variant="title3" rounded>
            {subject || 'Problems'}
          </AppText>
          <AppText variant="footnote" tone="secondary">
            Closest to you first. Experts answer. The session is the paid part.
          </AppText>
        </View>
      </SafeAreaView>
      <ProblemBoard
        subject={subject || null}
        viewer={user}
        onOpenSubject={(next) => router.push(`/problems?subject=${encodeURIComponent(next)}` as Href)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.sm,
  },
  flex: { flex: 1 },
});
