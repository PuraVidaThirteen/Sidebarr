import { Ionicons } from '@expo/vector-icons';
import { type Href, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OutlineSections } from '@/components/profile/outline';
import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { Tag } from '@/components/ui/tag';
import { AppText } from '@/components/ui/text';
import { LEGAL_CONTACT_EMAIL } from '@/constants/legal';
import { Fill, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import type { AuthProviderId } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { APP_BUILD, APP_VERSION, latestUpdate } from '@/utils/app-version';
import { confirmDeleteAccount } from '@/utils/confirm-delete-account';
import { DEFAULT_EVENT_RADIUS_MILES } from '@/utils/geo';

const PROVIDER_META: Record<AuthProviderId, { icon: keyof typeof Ionicons.glyphMap; label: string }> = {
  google: { icon: 'logo-google', label: 'Google' },
  linkedin: { icon: 'logo-linkedin', label: 'LinkedIn' },
  github: { icon: 'logo-github', label: 'GitHub' },
  apple: { icon: 'logo-apple', label: 'Apple' },
  email: { icon: 'mail', label: 'Email' },
};

function Row({
  icon,
  label,
  value,
  danger,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  danger?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const color = danger ? theme.danger : theme.text;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.settingRow, { opacity: pressed ? 0.6 : 1 }]}
      accessibilityRole="button">
      <View style={[styles.settingIcon, { backgroundColor: danger ? theme.dangerSoft : theme.surfaceSunken }]}>
        <Ionicons name={icon} size={18} color={danger ? theme.danger : theme.textSecondary} />
      </View>
      <AppText variant="callout" color={color} style={styles.flex}>
        {label}
      </AppText>
      {value ? (
        <AppText variant="footnote" tone="tertiary">
          {value}
        </AppText>
      ) : null}
      {onPress && !value ? <Ionicons name="chevron-forward" size={18} color={theme.textTertiary} /> : null}
    </Pressable>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow} accessible accessibilityLabel={`${label}: ${value}`}>
      <AppText variant="callout">{label}</AppText>
      <AppText variant="callout" tone="secondary">
        {value}
      </AppText>
    </View>
  );
}

export default function Profile() {
  const theme = useTheme();
  const router = useRouter();
  const { user, signOut, deleteAccount } = useAuth();
  if (!user) return null;
  const provider = PROVIDER_META[user.provider] ?? PROVIDER_META.email;

  const editProfile = () => router.push('/edit-profile' as Href);
  const openSupport = () => {
    Linking.openURL(`mailto:${LEGAL_CONTACT_EMAIL}?subject=Sidebarr%20support`).catch(() =>
      Alert.alert('Help & support', `Email us at ${LEGAL_CONTACT_EMAIL}`, [{ text: 'OK' }]),
    );
  };

  const confirmSignOut = () => {
    if (Platform.OS === 'web') {
      signOut();
      return;
    }
    Alert.alert('Sign out', 'Are you sure you want to sign out of Sidebarr?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.bannerWrap}>
          <LinearGradient
            colors={[theme.gradientStart, theme.gradientEnd]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.banner}
          />
          <SafeAreaView edges={['top']} style={styles.bannerBar}>
            <Pressable
              onPress={confirmSignOut}
              style={styles.bannerBtn}
              accessibilityLabel="Sign out">
              <Ionicons name="log-out-outline" size={20} color="#FFFFFF" />
            </Pressable>
          </SafeAreaView>
        </View>

        <View style={styles.container}>
          <View style={styles.identity}>
            <View style={styles.avatarWrap}>
              <Avatar name={user.name} uri={user.avatar} size={92} ring={theme.surface} />
            </View>
            <AppText variant="title2" rounded style={styles.name}>
              {user.name}
            </AppText>
            <AppText variant="subhead" tone="secondary" center>
              {user.headline}
            </AppText>
            <View style={styles.metaRow}>
              {user.company ? (
                <View style={styles.metaItem}>
                  <Ionicons name="business-outline" size={14} color={theme.textTertiary} />
                  <AppText variant="footnote" tone="tertiary">
                    {user.company}
                  </AppText>
                </View>
              ) : null}
              {user.location ? (
                <View style={styles.metaItem}>
                  <Ionicons name="location-outline" size={14} color={theme.textTertiary} />
                  <AppText variant="footnote" tone="tertiary">
                    {user.location}
                  </AppText>
                </View>
              ) : null}
              <View style={styles.metaItem}>
                <Ionicons name="navigate-outline" size={14} color={theme.textTertiary} />
                <AppText variant="footnote" tone="tertiary">
                  {user.eventRadius ?? DEFAULT_EVENT_RADIUS_MILES} mi
                </AppText>
              </View>
            </View>

            <View style={[styles.providerPill, { backgroundColor: theme.surfaceSunken }]}>
              <Ionicons name={provider.icon} size={13} color={theme.textSecondary} />
              <AppText variant="caption" tone="secondary">
                Signed in with {provider.label}
              </AppText>
            </View>
          </View>

          <OutlineSections
            experience={user.experience ?? []}
            expertise={user.expertise ?? []}
            linkedinUrl={user.linkedinUrl}
            onEdit={editProfile}
          />

          <Card padded style={styles.section}>
            <View style={styles.interestsHeader}>
              <AppText variant="headline">Networking for</AppText>
              <Pressable hitSlop={8} accessibilityRole="button" onPress={editProfile}>
                <AppText variant="subhead" tone="primary">
                  Edit
                </AppText>
              </Pressable>
            </View>
            {user.networkingFor && user.networkingFor.length > 0 ? (
              <View style={styles.interests}>
                {user.networkingFor.map((t) => (
                  <Tag key={t} label={t} tone="accent" />
                ))}
              </View>
            ) : (
              <Pressable onPress={editProfile} hitSlop={6}>
                <AppText variant="subhead" tone="tertiary">
                  Add what you&apos;re networking for so the right people reach out.
                </AppText>
              </Pressable>
            )}
          </Card>

          <Card padded style={styles.section}>
            <View style={styles.interestsHeader}>
              <AppText variant="headline">Interests</AppText>
              <Pressable hitSlop={8} accessibilityRole="button" onPress={editProfile}>
                <AppText variant="subhead" tone="primary">
                  Edit
                </AppText>
              </Pressable>
            </View>
            <View style={styles.interests}>
              {user.interests.map((t) => (
                <Tag key={t} label={t} tone="primary" />
              ))}
            </View>
          </Card>

          <Card padded style={[styles.section, styles.settings]}>
            <Row icon="create-outline" label="Edit profile" onPress={editProfile} />
            <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />
            <Row
              icon="options-outline"
              label="Feed algorithms"
              onPress={() => router.push('/algorithms' as Href)}
            />
            <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />
            <Row
              icon="calendar-outline"
              label="Event calendars"
              value={`${user.eventRadius ?? DEFAULT_EVENT_RADIUS_MILES} mi`}
              onPress={() => router.push('/connect-calendar' as Href)}
            />
            <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />
            <Row
              icon="notifications-outline"
              label="Notifications"
              onPress={() => router.push('/settings-notifications' as Href)}
            />
            <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />
            <Row
              icon="shield-checkmark-outline"
              label="Privacy"
              onPress={() => router.push('/settings-privacy' as Href)}
            />
            <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />
            <Row icon="link-outline" label="Connected accounts" value={provider.label} />
          </Card>

          <Card padded style={[styles.section, styles.settings]}>
            <Row
              icon="document-text-outline"
              label="Terms of Service"
              onPress={() => router.push('/legal/terms' as Href)}
            />
            <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />
            <Row
              icon="lock-closed-outline"
              label="Privacy Policy"
              onPress={() => router.push('/legal/privacy' as Href)}
            />
            <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />
            <Row icon="help-circle-outline" label="Help & support" onPress={openSupport} />
            <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />
            <Row icon="log-out-outline" label="Sign out" onPress={confirmSignOut} />
          </Card>

          <AppText variant="headline" accessibilityRole="header" style={styles.aboutTitle}>
            About
          </AppText>
          <Card padded style={styles.settings}>
            <InfoRow label="Version" value={APP_VERSION} />
            <View style={[styles.infoDivider, { backgroundColor: theme.border }]} />
            <InfoRow label="Build" value={APP_BUILD} />
            <View style={[styles.infoDivider, { backgroundColor: theme.border }]} />
            <InfoRow label="Latest update" value={latestUpdate()} />
          </Card>

          <View style={styles.dangerHeader}>
            <View style={[styles.dangerLine, { backgroundColor: theme.danger }]} />
            <Ionicons name="warning" size={16} color={theme.danger} />
            <AppText variant="callout" color={theme.danger} accessibilityRole="header">
              Danger
            </AppText>
            <View style={[styles.dangerLine, { backgroundColor: theme.danger }]} />
          </View>
          <AppText variant="footnote" tone="secondary" center>
            Deleting your account permanently removes your profile, messages, and connections. This can’t be undone.
          </AppText>
          <Card padded style={[styles.dangerCard, styles.settings]}>
            <Row icon="trash-outline" label="Delete account" danger onPress={() => confirmDeleteAccount(deleteAccount)} />
          </Card>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingBottom: Spacing.huge },
  bannerWrap: { height: 132 },
  banner: { ...Fill },
  bannerBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: Spacing.lg },
  bannerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.sm,
  },
  container: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.xl },
  identity: { alignItems: 'center', marginTop: -46 },
  avatarWrap: { borderRadius: 999 },
  name: { marginTop: Spacing.md },
  metaRow: { flexDirection: 'row', gap: Spacing.lg, marginTop: Spacing.sm, flexWrap: 'wrap', justifyContent: 'center' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  providerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    marginTop: Spacing.md,
  },
  section: { marginTop: Spacing.xxl },
  interestsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  interests: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  settings: { paddingVertical: Spacing.xs },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  settingIcon: { width: 36, height: 36, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
  dangerHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginTop: Spacing.huge, marginBottom: Spacing.sm },
  dangerLine: { flex: 1, height: 1 },
  dangerCard: { marginTop: Spacing.md },
  flex: { flex: 1 },
  rowDivider: { height: StyleSheet.hairlineWidth, marginLeft: 48 },
  aboutTitle: { marginTop: Spacing.xxl, marginBottom: Spacing.md },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.md, paddingVertical: Spacing.md },
  infoDivider: { height: StyleSheet.hairlineWidth },
});
