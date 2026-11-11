import { type Href, Redirect, Stack } from 'expo-router';

import { useAuth } from '@/context/auth';

export default function AuthLayout() {
  const { user } = useAuth();

  // Already signed in — new accounts finish setup, returning accounts enter the app.
  if (user?.setupRequired) return <Redirect href={'/onboarding' as Href} />;
  if (user) return <Redirect href="/(app)/discover" />;

  return (
    <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="welcome" />
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="email" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="verify" />
    </Stack>
  );
}
