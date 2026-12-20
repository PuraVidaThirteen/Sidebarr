import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/text';
import { useTheme } from '@/hooks/use-theme';

export function AvatarStack({
  uris,
  size = 28,
  max = 4,
  extra,
}: {
  uris: string[];
  size?: number;
  max?: number;
  /** Count to show as a "+N" chip after the avatars. */
  extra?: number;
}) {
  const theme = useTheme();
  const shown = uris.slice(0, max);
  const overlap = size * 0.38;

  return (
    <View style={styles.row}>
      {shown.map((uri, i) => (
        <Image
          key={`${uri}-${i}`}
          source={{ uri }}
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            marginLeft: i === 0 ? 0 : -overlap,
            borderWidth: 2,
            borderColor: theme.surface,
          }}
          contentFit="cover"
          transition={150}
        />
      ))}
      {extra && extra > 0 ? (
        <View
          style={[
            styles.more,
            {
              minWidth: size,
              height: size,
              borderRadius: size / 2,
              marginLeft: -overlap,
              backgroundColor: theme.surfaceSunken,
              borderColor: theme.surface,
            },
          ]}>
          <AppText variant="caption" tone="secondary" numberOfLines={1}>
            +{extra}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  more: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, paddingHorizontal: 3 },
});
