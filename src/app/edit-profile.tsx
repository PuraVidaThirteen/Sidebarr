import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExperienceEditor } from '@/components/profile/experience-editor';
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
import { getMyPhone, saveMyPhone } from '@/services/data/find-people';
import {
  draftsFromExperience,
  MAX_EXPERTISE,
  normalizeExpertise,
  normalizeLinkedinUrl,
  parseExperienceDrafts,
  type ExperienceDraft,
} from '@/services/profile/outline';
import { DEFAULT_EVENT_RADIUS_MILES, parseEventRadius } from '@/utils/geo';

export default function EditProfile() {
  const theme = useTheme();
  const router = useRouter();
  const { user, updateUser } = useAuth();

  const [name, setName] = useState(user?.name ?? '');
  const [headline, setHeadline] = useState(user?.headline ?? '');
  const [company, setCompany] = useState(user?.company ?? '');
  const [location, setLocation] = useState(user?.location ?? '');
  const [radius, setRadius] = useState(String(user?.eventRadius ?? DEFAULT_EVENT_RADIUS_MILES));
  const [interests, setInterests] = useState<string[]>(user?.interests ?? []);
  const [expertise, setExpertise] = useState<string[]>(user?.expertise ?? []);
  const [linkedin, setLinkedin] = useState(user?.linkedinUrl ?? '');
  const [roles, setRoles] = useState<ExperienceDraft[]>(() => draftsFromExperience(user?.experience ?? []));
  const [networkingFor, setNetworkingFor] = useState<string[]>(user?.networkingFor ?? []);
  // Null until it loads, so a failed load can't overwrite a saved number.
  const [savedPhone, setSavedPhone] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getMyPhone()
      .then((value) => {
        const shown = value ? `+${value}` : '';
        setSavedPhone(shown);
        setPhone(shown);
      })
      .catch(() => {});
  }, []);

  if (!user) return <Redirect href="/(auth)/welcome" />;

  const toggle = (label: string) =>
    setInterests((prev) => (prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]));
  const toggleGoal = (label: string) =>
    setNetworkingFor((prev) => (prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]));
  const toggleExpertise = (label: string) =>
    setExpertise((prev) => {
      if (prev.includes(label)) return prev.filter((x) => x !== label);
      if (prev.length >= MAX_EXPERTISE) return prev;
      return [...prev, label];
    });

  const save = async () => {
    if (!name.trim() || saving) return;
    const experience = parseExperienceDrafts(roles);
    if (experience.error) {
      setFormError(experience.error);
      return;
    }
    const link = normalizeLinkedinUrl(linkedin);
    if (link.error) {
      setFormError(link.error);
      return;
    }
    setFormError(null);
    setSaving(true);
    if (savedPhone !== null && phone.trim() !== savedPhone) {
      try {
        await saveMyPhone(phone);
      } catch (error) {
        const invalid = (error as { code?: string }).code === '22023';
        setFormError(
          invalid
            ? 'Enter a full phone number, with the country code if it is outside the US.'
            : "Couldn't save your phone number. Check your connection and try again.",
        );
        setSaving(false);
        return;
      }
    }
    updateUser({
      name: name.trim(),
      headline: headline.trim(),
      company: company.trim() || undefined,
      location: location.trim() || undefined,
      eventRadius: parseEventRadius(radius),
      interests,
      expertise: normalizeExpertise(expertise),
      experience: experience.entries,
      linkedinUrl: link.url,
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
            <TextField
              label="Phone (optional)"
              icon="call-outline"
              placeholder="305 555 0123"
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              value={phone}
              onChangeText={setPhone}
              editable={savedPhone !== null}
              hint="Never shown to anyone. People who already know your number can find you with it while your profile is discoverable."
            />
            <CompanyField value={company} onChange={setCompany} />
            <LocationField value={location} onChange={setLocation} />
            <TextField
              label="Event radius (miles)"
              icon="navigate-outline"
              placeholder="30"
              keyboardType="number-pad"
              value={radius}
              onChangeText={setRadius}
              hint="In-person events farther than this from your location are hidden. Virtual events always show."
            />
            <TextField
              label="LinkedIn profile (optional)"
              icon="logo-linkedin"
              placeholder="linkedin.com/in/your-name"
              autoCapitalize="none"
              autoCorrect={false}
              value={linkedin}
              onChangeText={setLinkedin}
              hint="A link to the long version. Sidebarr keeps the short one here."
            />
          </View>

          <ExperienceEditor drafts={roles} onChange={setRoles} />

          <AppText variant="subhead" tone="secondary" style={styles.interestsLabel}>
            Expertise
          </AppText>
          <AppText variant="footnote" tone="tertiary" style={styles.sectionHint}>
            What people can ask you about. Choose up to six. This stays separate from the interests you want to meet around.
          </AppText>
          <View style={styles.interests}>
            {INTEREST_POOL.map((label) => (
              <Tag key={label} label={label} selected={expertise.includes(label)} onPress={() => toggleExpertise(label)} />
            ))}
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
          {formError ? (
            <AppText variant="footnote" color={theme.accent} style={styles.formError}>
              {formError}
            </AppText>
          ) : null}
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
  footer: { paddingBottom: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.sm },
  formError: { marginLeft: 2 },
});
