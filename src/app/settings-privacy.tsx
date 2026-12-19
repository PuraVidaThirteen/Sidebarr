import { Ionicons } from '@expo/vector-icons';
import { type Href, Redirect, useRouter } from 'expo-router';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/ui/card';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { useTheme } from '@/hooks/use-theme';

export default function PrivacySettings() {
  const theme = useTheme();
  const router = useRouter();
  const { user, updateUser, deleteAccount } = useAuth();

  if (!user) return <Redirect href="/(auth)/welcome" />;
  const discoverable = user.discoverable ?? true;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={theme.text} />
        </Pressable>
        <AppText variant="headline">Privacy</AppText>
        <View style={styles.spacer} />
      </View>

      <View style={styles.content}>
        <Card padded>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="callout">Discoverable profile</AppText>
              <AppText variant="footnote" tone="secondary" style={styles.desc}>
                When on, people can find you in recommendations, or by your name, email, or phone number, and send you
                connection requests. Turn off to go private — you can still reach out to others.
              </AppText>
            </View>
            <Switch
              value={discoverable}
              onValueChange={(v) => updateUser({ discoverable: v })}
              trackColor={{ true: theme.primary, false: theme.borderStrong }}
              thumbColor="#FFFFFF"
            />
          </View>
        </Card>

        <AppText variant="footnote" tone="tertiary" style={styles.note}>
          Your existing connections always keep access to your profile.
        </AppText>

        <Card padded>
          <Pressable
            onPress={() =>
              Alert.alert(
                'Delete account',
                'This permanently deletes your profile, messages, and connections. This cannot be undone.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete account',
                    style: 'destructive',
                    onPress: () => {
                      deleteAccount().catch((error: Error) =>
                        Alert.alert('Could not delete account', error.message || 'Try again in a moment.'),
                      );
                    },
                  },
                ],
              )
            }
            accessibilityRole="button">
            <AppText variant="callout" color={theme.accent}>
              Delete account
            </AppText>
            <AppText variant="footnote" tone="secondary" style={styles.desc}>
              Removes your profile, messages, and sign-in from Sidebarr.
            </AppText>
          </Pressable>
        </Card>

        <Pressable onPress={() => router.push('/legal/privacy' as Href)} hitSlop={8}>
          <AppText variant="footnote" tone="primary">
            Read the full Privacy Policy
          </AppText>
        </Pressable>
        <Pressable onPress={() => router.push('/legal/terms' as Href)} hitSlop={8}>
          <AppText variant="footnote" tone="primary">
            Terms of Service
          </AppText>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  header: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  spacer: { width: 26 },
  content: { paddingTop: Spacing.lg, gap: Spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.lg },
  flex: { flex: 1 },
  desc: { marginTop: 4 },
  note: { paddingHorizontal: Spacing.sm },
});
