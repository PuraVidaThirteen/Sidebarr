import { requireOptionalNativeModule } from 'expo';
import * as Updates from 'expo-updates';

// Comes with expo-auth-session. Reading it here keeps the numbers those of the
// installed app: the ones in app.json change with every over-the-air update.
const app = requireOptionalNativeModule<{
  nativeApplicationVersion: string | null;
  nativeBuildVersion: string | null;
}>('ExpoApplication');

export const APP_VERSION = app?.nativeApplicationVersion ?? 'Unknown';
export const APP_BUILD = app?.nativeBuildVersion ?? 'Unknown';

/** When the running over-the-air update was published, or that there isn't one. */
export function latestUpdate(): string {
  if (!Updates.isEnabled || Updates.isEmbeddedLaunch || !Updates.createdAt) return 'None';
  return Updates.createdAt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
