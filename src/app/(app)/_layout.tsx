import { Ionicons } from '@expo/vector-icons';
import { type Href, Redirect, Tabs, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { type ColorValue, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth';
import { useTheme } from '@/hooks/use-theme';
import { takePendingInvite } from '@/services/invite/pending';

type TabIcon = { focused: keyof typeof Ionicons.glyphMap; unfocused: keyof typeof Ionicons.glyphMap };

const ICONS = {
  'network-map': { focused: 'planet', unfocused: 'planet-outline' },
  feed: { focused: 'newspaper', unfocused: 'newspaper-outline' },
  discover: { focused: 'compass', unfocused: 'compass-outline' },
  events: { focused: 'calendar', unfocused: 'calendar-outline' },
  connections: { focused: 'people', unfocused: 'people-outline' },
  profile: { focused: 'person-circle', unfocused: 'person-circle-outline' },
} satisfies Record<string, TabIcon>;

function TabBarIcon({
  name,
  color,
  focused,
  size,
}: {
  name: keyof typeof ICONS;
  color: ColorValue;
  focused: boolean;
  size: number;
}) {
  return (
    <Ionicons name={focused ? ICONS[name].focused : ICONS[name].unfocused} size={size} color={color as string} />
  );
}

export default function AppLayout() {
  const { user } = useAuth();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const ready = !!user && !user.setupRequired;

  // An invite opened before signing in continues here.
  useEffect(() => {
    if (!ready) return;
    takePendingInvite()
      .then((code) => code && router.push(`/invite/${code}` as Href))
      .catch(() => {});
  }, [ready, router]);

  // Not signed in — bounce to the welcome flow.
  if (!user) return <Redirect href="/(auth)/welcome" />;

  // A brand-new account finishes setup before the tabs. Returning accounts
  // go straight in, even if they never filled interests.
  if (user.setupRequired) return <Redirect href={'/onboarding' as Href} />;

  return (
    <View style={styles.root}>
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.tabActive,
        tabBarInactiveTintColor: theme.tabInactive,
        // Sized so "Conversations" fits small phones; the margin cancels the tab's own padding.
        tabBarLabelStyle: { fontSize: 10, fontWeight: '600', marginHorizontal: -5 },
        tabBarItemStyle: { paddingHorizontal: 0 },
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          // Android's navigation bar varies: a thin line, or three buttons.
          height: Platform.select({ ios: 88, default: 64 + insets.bottom }),
          paddingTop: 6,
        },
        sceneStyle: { backgroundColor: theme.background },
      }}>
      <Tabs.Screen
        name="network-map"
        options={{ title: 'Discover', tabBarIcon: (p) => <TabBarIcon name="network-map" {...p} /> }}
      />
      <Tabs.Screen name="feed" options={{ title: 'Conversations', tabBarIcon: (p) => <TabBarIcon name="feed" {...p} /> }} />
      <Tabs.Screen
        name="discover"
        options={{ title: 'People', tabBarIcon: (p) => <TabBarIcon name="discover" {...p} /> }}
      />
      <Tabs.Screen
        name="events"
        options={{ title: 'Sidebarr', tabBarIcon: (p) => <TabBarIcon name="events" {...p} /> }}
      />
      <Tabs.Screen
        name="connections"
        options={{ title: 'Relations', tabBarIcon: (p) => <TabBarIcon name="connections" {...p} /> }}
      />
      {/* Reachable via the profile avatar in each screen's header, not a tab. */}
      <Tabs.Screen name="profile" options={{ href: null }} />
    </Tabs>
      {/* Opaque status-bar safe area so scrolling content never shows behind
          the clock / wifi / battery. Sits above every tab screen. */}
      <View
        pointerEvents="none"
        style={[styles.statusScrim, { height: insets.top, backgroundColor: theme.background }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  statusScrim: { position: 'absolute', top: 0, left: 0, right: 0 },
});
