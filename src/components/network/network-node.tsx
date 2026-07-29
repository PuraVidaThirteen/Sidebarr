import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  FadeIn,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { Avatar } from '@/components/ui/avatar';
import { AppText } from '@/components/ui/text';
import { useTheme } from '@/hooks/use-theme';

type IconName = keyof typeof Ionicons.glyphMap;

export type NetworkNodeProps = {
  /** Center position within the canvas. */
  x: number;
  y: number;
  /** Diameter of the circle. */
  size: number;
  /** Ring / tint color (resolved theme token). */
  color: string;
  label?: string;
  sublabel?: string;
  /** Person node: avatar. */
  avatarName?: string;
  avatarUri?: string | null;
  /** Cluster node: icon + member count inside a tinted disc. */
  icon?: IconName;
  count?: number;
  /** Overflow / not-individually-rendered node — muted, still tappable. */
  dimmed?: boolean;
  /** Gentle breathing animation (the center "you" node). */
  pulse?: boolean;
  /** Let the user drag this bubble around the canvas. */
  draggable?: boolean;
  /**
   * Small badge on the top-right corner — e.g. "events available here". When
   * `count` > 1 the badge widens into a pill showing the number.
   */
  cornerBadge?: { icon: IconName; color: string; count?: number };
  /** Invite-mode selection state — draws a highlight ring + check badge. */
  selected?: boolean;
  /** Entrance stagger order. */
  index?: number;
  onPress?: () => void;
  accessibilityLabel?: string;
};

const CONTAINER_PAD = 26; // room for the label under the circle

export function NetworkNode({
  x,
  y,
  size,
  color,
  label,
  sublabel,
  avatarName,
  avatarUri,
  icon,
  count,
  dimmed,
  pulse,
  draggable,
  cornerBadge,
  selected,
  index = 0,
  onPress,
  accessibilityLabel,
}: NetworkNodeProps) {
  const theme = useTheme();
  // In invite mode a selected node shows a primary check, overriding any badge.
  const badge = selected ? { icon: 'checkmark' as IconName, color: theme.primary } : cornerBadge;
  const breathe = useSharedValue(1);
  const pressed = useSharedValue(0);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  useEffect(() => {
    if (!pulse) return;
    breathe.value = withRepeat(withTiming(1.08, { duration: 1600, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [pulse, breathe]);

  // Drag to reposition; tap to drill in. Race resolves to whichever the user
  // actually did (a small move keeps it a tap).
  const pan = Gesture.Pan()
    .enabled(!!draggable)
    .onBegin(() => {
      pressed.value = 1;
    })
    .onStart(() => {
      startX.value = dragX.value;
      startY.value = dragY.value;
    })
    .onUpdate((e) => {
      dragX.value = startX.value + e.translationX;
      dragY.value = startY.value + e.translationY;
    })
    .onFinalize(() => {
      pressed.value = 0;
    });

  const tap = Gesture.Tap()
    .enabled(!!onPress)
    .maxDistance(12)
    .onBegin(() => {
      pressed.value = 1;
    })
    .onEnd(() => {
      if (onPress) runOnJS(onPress)();
    })
    .onFinalize(() => {
      pressed.value = 0;
    });

  const gesture = Gesture.Race(pan, tap);

  const animStyle = useAnimatedStyle(() => {
    const scale = (pulse ? breathe.value : 1) * (1 - pressed.value * 0.06);
    return { transform: [{ translateX: dragX.value }, { translateY: dragY.value }, { scale }] };
  });

  const width = Math.max(size, 64) + CONTAINER_PAD;
  const isCluster = icon != null;

  // The whole positioned node is the gesture target, so its touch area moves
  // with the drag (translating an inner view would slide it out of the parent's
  // bounds and iOS would stop delivering taps to it).
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        entering={FadeIn.duration(320).delay(index * 45)}
        style={[styles.wrap, { left: x - width / 2, top: y - size / 2, width }, animStyle]}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={accessibilityLabel ?? label}>
        <View
          style={[styles.disc, { width: size, height: size, borderRadius: size / 2, opacity: dimmed ? 0.55 : 1 }]}>
          {selected ? (
            <View
              style={[
                styles.selectRing,
                { width: size + 10, height: size + 10, borderRadius: (size + 10) / 2, borderColor: theme.primary },
              ]}
            />
          ) : null}
          {isCluster ? (
            <View
              style={[
                styles.clusterDisc,
                {
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  backgroundColor: withAlpha(color, 0.16),
                  borderColor: color,
                },
              ]}>
              <Ionicons name={icon} size={size * 0.3} color={color} />
              {count != null ? (
                <AppText variant="caption" color={color} style={styles.count}>
                  {count}
                </AppText>
              ) : null}
            </View>
          ) : (
            <Avatar name={avatarName ?? '?'} uri={avatarUri} size={size} ring={color} />
          )}

          {badge ? (
            <View style={[styles.badge, { backgroundColor: badge.color, borderColor: theme.background }]}>
              <Ionicons name={badge.icon} size={10} color="#FFFFFF" />
              {badge.count != null && badge.count > 1 ? (
                <AppText variant="caption" color="#FFFFFF" style={styles.badgeCount}>
                  {badge.count}
                </AppText>
              ) : null}
            </View>
          ) : null}
        </View>

        {label ? (
          <AppText variant="caption" tone={dimmed ? 'tertiary' : 'secondary'} center numberOfLines={1} style={styles.label}>
            {label}
          </AppText>
        ) : null}
        {sublabel ? (
          <AppText variant="caption" tone="tertiary" center numberOfLines={1}>
            {sublabel}
          </AppText>
        ) : null}
      </Animated.View>
    </GestureDetector>
  );
}

/** Turn a hex/rgb theme color into a translucent fill for cluster discs. */
function withAlpha(color: string, alpha: number): string {
  if (color.startsWith('#') && (color.length === 7 || color.length === 4)) {
    const hex =
      color.length === 4
        ? color
            .slice(1)
            .split('')
            .map((c) => c + c)
            .join('')
        : color.slice(1);
    const n = parseInt(hex, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }
  return color;
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', alignItems: 'center', gap: 4 },
  disc: { alignItems: 'center', justifyContent: 'center' },
  selectRing: { position: 'absolute', borderWidth: 2.5 },
  clusterDisc: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  count: { marginTop: 1, fontWeight: '700' },
  label: { maxWidth: 88, marginTop: 2 },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    paddingHorizontal: 3,
    borderWidth: 2,
  },
  badgeCount: { fontSize: 11, lineHeight: 13, fontWeight: '800' },
});
