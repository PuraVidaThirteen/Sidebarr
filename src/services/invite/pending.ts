import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'sidebarr.pending-invite.v1';

/** Keep an invite opened while signed out, so it can be used after signing in. */
export async function savePendingInvite(code: string): Promise<void> {
  await AsyncStorage.setItem(KEY, code);
}

/** The kept invite, once. */
export async function takePendingInvite(): Promise<string | null> {
  const code = await AsyncStorage.getItem(KEY);
  if (code) await AsyncStorage.removeItem(KEY);
  return code;
}
