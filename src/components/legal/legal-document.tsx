import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import type { LegalDocument as LegalDocumentType } from '@/constants/legal-docs';
import { useTheme } from '@/hooks/use-theme';

export function LegalDocument({ doc }: { doc: LegalDocumentType }) {
  const theme = useTheme();
  const router = useRouter();

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          hitSlop={12}
          accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={theme.text} />
        </Pressable>
        <AppText variant="headline" numberOfLines={1} style={styles.headerTitle}>
          {doc.title.replace('Sidebarr ', '')}
        </AppText>
        <View style={styles.spacer} />
      </View>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <AppText variant="title2" rounded>
          {doc.title}
        </AppText>
        <AppText variant="footnote" tone="tertiary" style={styles.updated}>
          Last updated: {doc.updated}
        </AppText>
        <AppText variant="body" tone="secondary" style={styles.intro}>
          {doc.intro}
        </AppText>
        {doc.sections.map((section) => (
          <View key={section.heading} style={styles.section}>
            <AppText variant="headline">{section.heading}</AppText>
            {section.body.map((p, i) => (
              <AppText key={`${section.heading}-${i}`} variant="body" tone="secondary" style={styles.para}>
                {p}
              </AppText>
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
  },
  headerTitle: { flex: 1, textAlign: 'center' },
  spacer: { width: 26 },
  body: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.huge },
  updated: { marginTop: Spacing.sm },
  intro: { marginTop: Spacing.lg },
  section: { marginTop: Spacing.xxl, gap: Spacing.sm },
  para: { marginTop: 4 },
});
