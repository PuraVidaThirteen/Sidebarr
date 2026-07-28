import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AvatarPicker } from '@/components/ui/avatar-picker';
import { Button } from '@/components/ui/button';
import { CompanyField } from '@/components/ui/company-field';
import { LocationField } from '@/components/ui/location-field';
import { Tag } from '@/components/ui/tag';
import { TextField } from '@/components/ui/text-field';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { INTEREST_POOL, NETWORKING_GOALS } from '@/data/mock';
import { useTheme } from '@/hooks/use-theme';

export default function EditProfile() {
  const theme = useTheme();
  const router = useRouter();
  const { user, updateUser } = useAuth();

  const [name, setName] = useState(user?.name ?? '');
  const [headline, setHeadline] = useState(user?.headline ?? '');
  const [company, setCompany] = useState(user?.company ?? '');
  const [location, setLocation] = useState(user?.location ?? '');
  const [interests, setInterests] = useState<string[]>(user?.interests ?? []);
  const [networkingFor, setNetworkingFor] = useState<string[]>(user?.networkingFor ?? []);
  const [saving, setSaving] = useState(false);

  if (!user) return <Redirect href="/(auth)/welcome" />;

  const toggle = (label: string) =>
    setInterests((prev) => (prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]));
  const toggleGoal = (label: string) =>
    setNetworkingFor((prev) => (prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]));

  const save = () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    updateUser({
      name: name.trim(),
      headline: headline.trim(),
      company: company.trim() || undefined,
      location: location.trim() || undefined,
      interests,
      networkingFor,
    });
    router.back();
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Cancel">
          <Ionicons name="close" size={26} color={theme.text} />
        </Pressable>
        <AppText variant="headline">Edit profile</AppText>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.avatar}>
            <AvatarPicker caption="Add a profile photo" />
          </View>
          <View style={styles.fields}>
            <TextField label="Name" icon="person-outline" placeholder="Your name" autoCapitalize="words" value={name} onChangeText={setName} />
            <TextField label="Headline" icon="briefcase-outline" placeholder="Founder & Product Lead" value={headline} onChangeText={setHeadline} />
            <CompanyField value={company} onChange={setCompany} />
            <LocationField value={location} onChange={setLocation} />
          </View>

          <AppText variant="subhead" tone="secondary" style={styles.interestsLabel}>
            Networking for
          </AppText>
          <AppText variant="footnote" tone="tertiary" style={styles.sectionHint}>
            What you&apos;re here for right now — shown on your card so the right people reach out.
          </AppText>
          <View style={styles.interests}>
            {NETWORKING_GOALS.map((label) => (
              <Tag key={label} label={label} selected={networkingFor.includes(label)} onPress={() => toggleGoal(label)} />
            ))}
          </View>

          <AppText variant="subhead" tone="secondary" style={styles.interestsLabel}>
            Interests
          </AppText>
          <View style={styles.interests}>
            {INTEREST_POOL.map((label) => (
              <Tag key={label} label={label} selected={interests.includes(label)} onPress={() => toggle(label)} />
            ))}
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <Button label="Save changes" icon="checkmark" loading={saving} disabled={!name.trim()} onPress={save} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  flex: { flex: 1 },
  header: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerSpacer: { width: 26 },
  scroll: { paddingTop: Spacing.lg, paddingBottom: Spacing.xxl },
  avatar: { alignItems: 'center', marginBottom: Spacing.xl },
  fields: { gap: Spacing.lg },
  interestsLabel: { marginTop: Spacing.xxl, marginBottom: Spacing.sm, marginLeft: 2 },
  sectionHint: { marginBottom: Spacing.md, marginLeft: 2 },
  interests: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  footer: { paddingBottom: Spacing.lg, paddingTop: Spacing.sm },
});
