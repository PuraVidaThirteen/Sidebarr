import { Contact, ContactField, getPermissionsAsync, requestPermissionsAsync } from 'expo-contacts';
import { Platform } from 'react-native';

import { toFriends, type Friend } from './friends';

/** `limited` is iOS 18+, where someone shares only the contacts they choose. */
export type ContactsAccess = 'unavailable' | 'ask' | 'denied' | 'limited' | 'all';

type Permission = Awaited<ReturnType<typeof getPermissionsAsync>>;

function accessFrom(permission: Permission): ContactsAccess {
  if (permission.granted) return permission.accessPrivileges === 'limited' ? 'limited' : 'all';
  return permission.canAskAgain ? 'ask' : 'denied';
}

/**
 * Off on Android: reading contacts there needs full access, which Google Play
 * restricts, so app.json blocks the permission. People type a number or share.
 */
export async function contactsAccess(): Promise<ContactsAccess> {
  if (Platform.OS === 'web' || Platform.OS === 'android') return 'unavailable';
  return accessFrom(await getPermissionsAsync());
}

export async function askForContacts(): Promise<ContactsAccess> {
  return accessFrom(await requestPermissionsAsync());
}

/** Lets someone with limited access share more contacts (iOS 18+). */
export async function chooseMoreContacts(): Promise<void> {
  await Contact.presentAccessPicker();
}

/** Read on the phone for this screen only. Contacts are never uploaded or saved. */
export async function readFriends(): Promise<Friend[]> {
  return toFriends(await Contact.getAllDetails([ContactField.FULL_NAME, ContactField.PHONES, ContactField.EMAILS] as const));
}
