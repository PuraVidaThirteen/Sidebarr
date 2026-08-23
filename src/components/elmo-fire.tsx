import { Image } from 'expo-image';

const SOURCE = require('../../assets/images/elmo-fire.png');

/** Hellmo reaction sticker — the photo, not a drawing. */
export function ElmoFire({ size = 22 }: { size?: number }) {
  return (
    <Image
      source={SOURCE}
      style={{ width: size, height: size, borderRadius: Math.max(3, size * 0.18) }}
      contentFit="cover"
      accessibilityLabel="Elmo fire"
    />
  );
}
