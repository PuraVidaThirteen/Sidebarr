import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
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
    body: 'State a specific problem. People who know that subject can answer.',
  },
];

/**
 * Screen heights in points: iPhone SE is 667, mini 812, 16e/15 844-852,
 * 17 Pro 874, Pro Max 956. Below these, the hero and list tighten so all four
 * highlights fit above the buttons; anything that still does not fit scrolls.
 */
const SHORT = 900;
const VERY_SHORT = 720;

export default function Welcome() {
  const theme = useTheme();
  const router = useRouter();
  const { height } = useWindowDimensions();
  const size = height < VERY_SHORT ? 'xs' : height < SHORT ? 'sm' : 'md';
  const layout = LAYOUT[size];

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <LinearGradient
        colors={[theme.gradientStart, theme.gradientEnd]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.hero}>
        <SafeAreaView edges={['top']} style={styles.heroInner}>
          <View style={{ paddingTop: layout.heroPad, paddingBottom: layout.heroPad }}>
            <LogoMark size={layout.logo} />
            <AppText
              variant={layout.title}
              color="#FFFFFF"
              style={{ marginTop: layout.titleGap }}
              rounded>
              Networking,{'\n'}reimagined.
            </AppText>
            {layout.sub ? (
              <AppText variant={layout.sub} color="rgba(255,255,255,0.9)" style={styles.heroSub}>
                Sidebarr brings the people, events and conversations that grow your career into one place.
              </AppText>
            ) : null}
          </View>
        </SafeAreaView>
      </LinearGradient>

      <View style={[styles.highlights, { gap: layout.listGap, paddingTop: layout.listTop }]}>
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
      </View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={[styles.body, { borderTopColor: theme.border }]}>
        <View style={[styles.cta, { gap: layout.ctaGap }]}>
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
  heroSub: { marginTop: Spacing.md, maxWidth: 340 },
  scroll: { flexGrow: 1 },
  body: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  flex: { flex: 1 },
  highlights: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.lg },
  highlight: { flexDirection: 'row', gap: Spacing.lg, alignItems: 'flex-start' },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  highlightBody: { marginTop: 2 },
  cta: { paddingBottom: Spacing.sm },
});

// Phones under VERY_SHORT drop the hero summary: the highlights carry it.
const LAYOUT = {
  md: {
    heroPad: Spacing.huge,
    logo: 64,
    title: 'display',
    titleGap: Spacing.xl,
    sub: 'body',
    listTop: Spacing.xxxl,
    listGap: Spacing.xl,
    ctaGap: Spacing.md,
  },
  sm: {
    heroPad: Spacing.xl,
    logo: 48,
    title: 'display',
    titleGap: Spacing.lg,
    sub: 'callout',
    listTop: Spacing.xl,
    listGap: Spacing.lg,
    ctaGap: Spacing.sm,
  },
  xs: {
    heroPad: Spacing.lg,
    logo: 40,
    title: 'title1',
    titleGap: Spacing.md,
    sub: null,
    listTop: Spacing.lg,
    listGap: Spacing.md,
    ctaGap: Spacing.sm,
  },
} as const;
