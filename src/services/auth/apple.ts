import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform } from 'react-native';

import { AuthCancelled, type ProviderProfile } from './types';

/** Whether native Sign in with Apple is available on this device. */
export async function isAppleAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

/**
 * Native Sign in with Apple.
 *
 * Apple only returns the user's name/email on the *first* authorization, so a
 * real backend should persist them keyed by `credential.user`. The
 * `identityToken` here is what you'd POST to the backend to verify and mint a
 * Network session.
 */
export async function signInWithApple(): Promise<ProviderProfile & { identityToken: string | null }> {
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });

    const name = [credential.fullName?.givenName, credential.fullName?.familyName]
      .filter(Boolean)
      .join(' ');

    return {
      provider: 'apple',
      subjectId: credential.user,
      name: name || undefined,
      email: credential.email ?? undefined,
      identityToken: credential.identityToken,
    };
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') throw new AuthCancelled();
    throw e;
  }
}
