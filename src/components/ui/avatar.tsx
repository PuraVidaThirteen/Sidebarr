import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { AppText } from './text';

export type AvatarProps = {
  name: string;
  uri?: string | null;
  size?: number;
  /** Ring color, e.g. to indicate "online" or "new". */
  ring?: string;
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('');
}

/** Deterministic brand-tinted color from a name, so avatars feel intentional. */
function colorFor(name: string) {
  const palette = [Brand.iris500, Brand.coral500, Brand.mint500, Brand.amber500, Brand.iris400];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return palette[hash % palette.length];
}

export function Avatar({ name, uri, size = 48, ring }: AvatarProps) {
  const theme = useTheme();
  const radius = size / 2;

  const inner = uri ? (
    <Image
      source={{ uri }}
      style={{ width: size, height: size, borderRadius: radius }}
      contentFit="cover"
      transition={200}
    />
  ) : (
    <View
      style={[
        styles.fallback,
        { width: size, height: size, borderRadius: radius, backgroundColor: colorFor(name) },
      ]}>
      <AppText variant={size >= 56 ? 'title3' : 'subhead'} color="#FFFFFF" rounded>
        {initials(name)}
      </AppText>
    </View>
  );

  if (!ring) return inner;

  return (
    <View
      style={{
        padding: 2,
        borderRadius: radius + 4,
        borderWidth: 2,
        borderColor: ring,
        backgroundColor: theme.surface,
      }}>
      {inner}
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center' },
});
