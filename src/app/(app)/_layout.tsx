import { Ionicons } from '@expo/vector-icons';
import { type Href, Redirect, Tabs } from 'expo-router';
import { type ColorValue, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Type } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { useTheme } from '@/hooks/use-theme';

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

  // Not signed in — bounce to the welcome flow.
  if (!user) return <Redirect href="/(auth)/welcome" />;

  // Signed in but hasn't picked interests yet — capture a profile first so
  // matching has something to work with.
  // `/onboarding` is a valid route; the cast covers typed-routes generation lag.
  if (user.interests.length === 0) return <Redirect href={'/onboarding' as Href} />;

  return (
    <View style={styles.root}>
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.tabActive,
        tabBarInactiveTintColor: theme.tabInactive,
        tabBarLabelStyle: { fontSize: Type.caption.fontSize, fontWeight: '600' },
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: Platform.select({ ios: 88, default: 64 }),
          paddingTop: 6,
        },
        sceneStyle: { backgroundColor: theme.background },
      }}>
      <Tabs.Screen
        name="network-map"
        options={{ title: 'Network', tabBarIcon: (p) => <TabBarIcon name="network-map" {...p} /> }}
      />
      <Tabs.Screen name="feed" options={{ title: 'Feed', tabBarIcon: (p) => <TabBarIcon name="feed" {...p} /> }} />
      <Tabs.Screen
        name="discover"
        options={{ title: 'Discover', tabBarIcon: (p) => <TabBarIcon name="discover" {...p} /> }}
      />
      <Tabs.Screen
        name="events"
        options={{ title: 'Events', tabBarIcon: (p) => <TabBarIcon name="events" {...p} /> }}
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
