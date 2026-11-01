import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LogoMark } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { LegalBlurb } from '@/components/auth/legal-blurb';
import { AppText } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const HIGHLIGHTS: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string }[] = [
  {
    icon: 'sparkles',
    title: 'Smart matches',
    body: 'Meet people whose goals line up with yours — not just job titles.',
  },
  {
    icon: 'calendar',
    title: 'Events worth attending',
    body: 'Create events, paste a Luma or Eventbrite link, or browse what\'s nearby.',
  },
  {
    icon: 'people',
    title: 'Relationships, not contacts',
    body: 'Turn a hello into a real, lasting professional connection.',
  },
  {
    icon: 'school-outline',
    title: 'Ask an expert',
    body: 'State a specific problem. People who know that subject answer, and you can book time with the one who helps.',
  },
];

export default function Welcome() {
  const theme = useTheme();
  const router = useRouter();

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <LinearGradient
        colors={[theme.gradientStart, theme.gradientEnd]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.hero}>
        <SafeAreaView edges={['top']} style={styles.heroInner}>
          <View style={styles.heroContent}>
            <LogoMark size={64} />
            <AppText variant="display" color="#FFFFFF" style={styles.heroTitle} rounded>
              Networking,{'\n'}reimagined.
            </AppText>
            <AppText variant="body" color="rgba(255,255,255,0.9)" style={styles.heroSub}>
              Sidebarr brings the people, events and conversations that grow your career into one place.
            </AppText>
          </View>
        </SafeAreaView>
      </LinearGradient>

      <SafeAreaView edges={['bottom']} style={styles.body}>
        <ScrollView style={styles.flex} contentContainerStyle={styles.highlights} showsVerticalScrollIndicator={false}>
          {HIGHLIGHTS.map((h) => (
            <View key={h.title} style={styles.highlight}>
              <View style={[styles.iconBadge, { backgroundColor: theme.primarySoft }]}>
                <Ionicons name={h.icon} size={20} color={theme.primary} />
              </View>
              <View style={styles.flex}>
                <AppText variant="headline">{h.title}</AppText>
                <AppText variant="footnote" tone="secondary" style={styles.highlightBody}>
                  {h.body}
                </AppText>
              </View>
            </View>
          ))}
        </ScrollView>

        <View style={styles.cta}>
          <Button
            label="Get started"
            icon="arrow-forward"
            onPress={() => router.push({ pathname: '/(auth)/sign-in', params: { mode: 'signup' } })}
          />
          <Pressable
            onPress={() => router.push({ pathname: '/(auth)/sign-in', params: { mode: 'login' } })}
            hitSlop={8}
            accessibilityRole="link"
            accessibilityLabel="Log in to an existing account">
            <AppText variant="footnote" tone="tertiary" center>
              Already have an account?{' '}
              <AppText variant="footnote" tone="primary">
                Log in
              </AppText>
            </AppText>
          </Pressable>
          <LegalBlurb />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: {
    borderBottomLeftRadius: Radius.xl + 12,
    borderBottomRightRadius: Radius.xl + 12,
    overflow: 'hidden',
  },
  heroInner: { paddingHorizontal: Spacing.xl },
  heroContent: { paddingTop: Spacing.huge, paddingBottom: Spacing.huge },
  heroTitle: { marginTop: Spacing.xl },
  heroSub: { marginTop: Spacing.md, maxWidth: 340 },
  body: { flex: 1, justifyContent: 'space-between', paddingHorizontal: Spacing.xl },
  flex: { flex: 1 },
  highlights: { gap: Spacing.xl, paddingTop: Spacing.xxxl, paddingBottom: Spacing.lg },
  highlight: { flexDirection: 'row', gap: Spacing.lg, alignItems: 'flex-start' },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  highlightBody: { marginTop: 2 },
  cta: { paddingBottom: Spacing.lg, gap: Spacing.md },
});
