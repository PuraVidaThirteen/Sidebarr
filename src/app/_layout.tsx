import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { LogBox } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ReportReasonSheetHost } from '@/components/safety/report-reason-sheet';
import { DesktopFrame } from '@/components/web/desktop-frame';
import { Colors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/context/auth';
import { useScheme } from '@/hooks/use-theme';

// Benign dev-only noise from React Native's classic Animated (Modal/navigation
// transitions finishing after their listener detaches). Not from our code, and
// it never fires in release builds — quiet just this one message.
LogBox.ignoreLogs(['Sending `onAnimatedValueUpdate`']);

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const scheme = useScheme();
  const { user, initializing } = useAuth();

  useEffect(() => {
    if (!initializing) SplashScreen.hideAsync().catch(() => {});
  }, [initializing]);

  if (initializing) return null;

  const navTheme = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const themed = {
    ...navTheme,
    colors: {
      ...navTheme.colors,
      background: Colors[scheme].background,
      card: Colors[scheme].surface,
      text: Colors[scheme].text,
      border: Colors[scheme].border,
      primary: Colors[scheme].primary,
    },
  };

  return (
    <DesktopFrame>
    <ThemeProvider value={themed}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors[scheme].background } }}>
        <Stack.Screen name="index" />
        <Stack.Protected guard={!user}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={!!user}>
          <Stack.Screen name="(app)" />
          <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
          <Stack.Screen name="invite-friends" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          {/* Not pop-ups: these open person/[id], a card, which iOS would put behind a pop-up. */}
          <Stack.Screen name="find-people" />
          <Stack.Screen name="import-contacts" />
          <Stack.Screen name="quick-connect" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="edit-profile" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="settings-privacy" />
          <Stack.Screen name="settings-notifications" />
          <Stack.Screen name="messages" />
          <Stack.Screen name="chat/[id]" />
          <Stack.Screen name="group/[id]" />
          <Stack.Screen name="post/[id]" />
          <Stack.Screen name="compose-post" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="compose-event" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="compose-gathering" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="compose-problem" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="expert-apply" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="problems" />
          <Stack.Screen name="problem/[id]" options={{ presentation: 'card', headerShown: false }} />
          <Stack.Screen name="connect-calendar" />
          <Stack.Screen name="algorithms" />
          <Stack.Screen name="algorithm/[id]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="person/[id]" options={{ presentation: 'card', headerShown: false }} />
          <Stack.Screen name="event/[id]" options={{ presentation: 'card', headerShown: false }} />
        </Stack.Protected>
        <Stack.Screen name="legal" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="auth-callback" />
        <Stack.Screen name="invite/[code]" />
      </Stack>
      <ReportReasonSheetHost />
    </ThemeProvider>
    </DesktopFrame>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
