import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '@/context/auth';
import { useTheme } from '@/hooks/use-theme';
import { uploadAvatar } from '@/services/data/avatar';

import { Avatar } from './avatar';
import { AppText } from './text';

type Props = {
  size?: number;
  /** Optional caption under the avatar, e.g. "Add a profile photo". */
  caption?: string;
};

/**
 * Tappable avatar that lets the user pick a photo from their library, crops it
 * square, uploads it, and saves the URL onto their profile. Shows a camera
 * badge and a spinner while uploading. Used on onboarding and edit-profile.
 */
export function AvatarPicker({ size = 96, caption }: Props) {
  const theme = useTheme();
  const { user, updateUser } = useAuth();
  const [uploading, setUploading] = useState(false);

  if (!user) return null;

  const pick = async () => {
    if (uploading) return;

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Photo access needed',
        'Allow photo library access in Settings to choose a profile picture.',
        [{ text: 'OK' }],
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.[0]) return;

    setUploading(true);
    try {
      const url = await uploadAvatar(user.id, result.assets[0]);
      updateUser({ avatar: url });
    } catch {
      Alert.alert('Upload failed', 'We couldn’t upload that photo. Please try again.', [{ text: 'OK' }]);
    } finally {
      setUploading(false);
    }
  };

  const badge = Math.round(size * 0.32);

  return (
    <View style={styles.wrap}>
      <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel="Change profile photo" style={styles.avatarWrap}>
        <Avatar name={user.name} uri={user.avatar} size={size} ring={theme.surface} />
        <View
          style={[
            styles.badge,
            { width: badge, height: badge, borderRadius: badge / 2, backgroundColor: theme.primary, borderColor: theme.background },
          ]}>
          <Ionicons name="camera" size={badge * 0.5} color="#FFFFFF" />
        </View>
        {uploading ? (
          <View style={[styles.overlay, { borderRadius: size / 2 }]}>
            <ActivityIndicator color="#FFFFFF" />
          </View>
        ) : null}
      </Pressable>
      {caption ? (
        <Pressable onPress={pick} hitSlop={8}>
          <AppText variant="subhead" tone="primary" style={styles.caption}>
            {user.avatar ? 'Change photo' : caption}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 10 },
  avatarWrap: { position: 'relative' },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: { textAlign: 'center' },
});
