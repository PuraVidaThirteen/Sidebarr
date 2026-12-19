import { Alert } from 'react-native';

/** Asks twice before deleting, so a stray tap can't remove an account. */
export function confirmDeleteAccount(deleteAccount: () => Promise<void>) {
  const remove = () => {
    deleteAccount().catch((error: Error) =>
      Alert.alert('Could not delete account', error.message || 'Try again in a moment.'),
    );
  };
  const askAgain = () =>
    Alert.alert(
      'Are you really, really sure?',
      'Last chance. Your account will be gone for good, and we can’t bring it back.',
      [
        { text: 'Keep my account', style: 'cancel' },
        { text: 'Yes, delete forever', style: 'destructive', onPress: remove },
      ],
    );
  Alert.alert(
    'Delete your account?',
    'This permanently deletes your profile, messages, and connections. This cannot be undone.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', style: 'destructive', onPress: askAgain },
    ],
  );
}
