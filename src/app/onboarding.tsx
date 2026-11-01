import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AvatarPicker } from '@/components/ui/avatar-picker';
import { Button } from '@/components/ui/button';
import { Tag } from '@/components/ui/tag';
import { TextField } from '@/components/ui/text-field';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { INTEREST_POOL, NETWORKING_GOALS } from '@/data/mock';
import { useTheme } from '@/hooks/use-theme';
import { MAX_EXPERTISE, normalizeExpertise } from '@/services/profile/outline';

const MIN_INTERESTS = 3;

export default function Onboarding() {
  const theme = useTheme();
  const router = useRouter();
  const { user, updateUser } = useAuth();

  const [headline, setHeadline] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [expertise, setExpertise] = useState<string[]>([]);
  const [goals, setGoals] = useState<string[]>([]);

  // Nothing to set up if you're not signed in.
  if (!user) return <Redirect href="/(auth)/welcome" />;

  const toggle = (label: string) =>
    setSelected((prev) => (prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]));
  const toggleGoal = (label: string) =>
    setGoals((prev) => (prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]));
  const toggleExpertise = (label: string) =>
    setExpertise((prev) => {
      if (prev.includes(label)) return prev.filter((x) => x !== label);
      if (prev.length >= MAX_EXPERTISE) return prev;
      return [...prev, label];
    });

  const enough = selected.length >= MIN_INTERESTS;

  const finish = () => {
    if (!enough) return;
    updateUser({
      interests: selected,
      expertise: normalizeExpertise(expertise),
      onboardedAt: new Date().toISOString(),
      setupRequired: false,
      ...(goals.length ? { networkingFor: goals } : {}),
      ...(headline.trim() ? { headline: headline.trim() } : {}),
    });
    router.replace('/(app)/discover');
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <AppText variant="footnote" tone="primary">
          Welcome to Sidebarr
        </AppText>
        <AppText variant="title1" rounded style={styles.title}>
          What are you into?
        </AppText>
        <AppText variant="body" tone="secondary" style={styles.sub}>
          Pick a few interests so we can introduce you to the right people. Choose at least {MIN_INTERESTS}.
        </AppText>

        <View style={styles.avatar}>
          <AvatarPicker caption="Add a profile photo" />
        </View>

        <View style={styles.field}>
          <TextField
            label="Your headline (optional)"
            icon="briefcase-outline"
            placeholder="Founder & Product Lead"
            autoCapitalize="sentences"
            value={headline}
            onChangeText={setHeadline}
          />
        </View>

        <View style={styles.interestsHeader}>
          <AppText variant="subhead" tone="secondary">
            Interests
          </AppText>
          <AppText variant="caption" tone={enough ? 'primary' : 'tertiary'}>
            {selected.length} selected
          </AppText>
        </View>
        <View style={styles.tags}>
          {INTEREST_POOL.map((label) => (
            <Tag key={label} label={label} selected={selected.includes(label)} onPress={() => toggle(label)} />
          ))}
        </View>

        <View style={styles.interestsHeader}>
          <AppText variant="subhead" tone="secondary">
            Expertise
          </AppText>
          <AppText variant="caption" tone="tertiary">
            optional
          </AppText>
        </View>
        <AppText variant="footnote" tone="tertiary" style={styles.goalsHint}>
          What people can ask you about. This stays separate from the interests you want to meet around.
        </AppText>
        <View style={styles.tags}>
          {INTEREST_POOL.map((label) => (
            <Tag key={label} label={label} selected={expertise.includes(label)} onPress={() => toggleExpertise(label)} />
          ))}
        </View>

        <View style={styles.interestsHeader}>
          <AppText variant="subhead" tone="secondary">
            Networking for
          </AppText>
          <AppText variant="caption" tone="tertiary">
            optional
          </AppText>
        </View>
        <AppText variant="footnote" tone="tertiary" style={styles.goalsHint}>
          What are you here for? This shows on your card so the right people reach out.
        </AppText>
        <View style={styles.tags}>
          {NETWORKING_GOALS.map((label) => (
            <Tag key={label} label={label} selected={goals.includes(label)} onPress={() => toggleGoal(label)} />
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button
          label={enough ? 'Start networking' : `Pick ${MIN_INTERESTS - selected.length} more`}
          icon={enough ? 'arrow-forward' : undefined}
          disabled={!enough}
          onPress={finish}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  scroll: { paddingTop: Spacing.xxl, paddingBottom: Spacing.xxl },
  title: { marginTop: Spacing.xs },
  sub: { marginTop: Spacing.sm },
  avatar: { alignItems: 'center', marginTop: Spacing.xxl },
  field: { marginTop: Spacing.xl },
  interestsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.xxl,
    marginBottom: Spacing.md,
  },
  goalsHint: { marginTop: -Spacing.xs, marginBottom: Spacing.md },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  footer: { paddingBottom: Spacing.lg, paddingTop: Spacing.sm },
});
