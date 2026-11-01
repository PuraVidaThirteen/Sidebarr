import { type Href, Redirect } from 'expo-router';

import { useAuth } from '@/context/auth';

export default function Index() {
  const { user } = useAuth();
  if (!user) return <Redirect href="/(auth)/welcome" />;
  if (user.setupRequired) return <Redirect href={'/onboarding' as Href} />;
  return <Redirect href="/(app)/discover" />;
}
