import { Fragment, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { LogoMark } from '@/components/brand/logo';
import { Colors, Fill } from '@/constants/theme';
import { LOGO_MODULES, qrArt } from '@/utils/qr-art';

const INK = 'url(#qr-ink)';

/** A member's QR code in Sidebarr's style. Place it on white: inverted codes often fail to scan. */
export function BrandQr({ value, size }: { value: string; size: number }) {
  const art = useMemo(() => qrArt(value), [value]);
  const logo = (size / art.size) * (LOGO_MODULES - 1.5);

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={`0 0 ${art.size} ${art.size}`}>
        <Defs>
          <LinearGradient id="qr-ink" gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={art.size} y2={art.size}>
            <Stop offset="0" stopColor={Colors.light.gradientStart} />
            <Stop offset="1" stopColor={Colors.light.gradientEnd} />
          </LinearGradient>
        </Defs>
        <Path d={art.links} stroke={INK} strokeWidth={0.4} fill="none" />
        <Path d={art.dots} fill={INK} />
        {art.eyes.map(({ x, y }) => (
          <Fragment key={`${x}-${y}`}>
            <Rect x={x + 0.5} y={y + 0.5} width={6} height={6} rx={1.9} stroke={INK} strokeWidth={1} fill="none" />
            <Rect x={x + 2} y={y + 2} width={3} height={3} rx={1.1} fill={INK} />
          </Fragment>
        ))}
      </Svg>
      <View style={styles.logo}>
        <LogoMark size={logo} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  logo: { ...Fill, alignItems: 'center', justifyContent: 'center' },
});
