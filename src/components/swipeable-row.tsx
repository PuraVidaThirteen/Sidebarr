import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const SWIPE_THRESHOLD = 88;
const SWIPE_VELOCITY = 900;

export type SwipeAction = 'dismiss' | 'open';

function bump() {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

export function SwipeableRow({
  itemKey,
  onSwipeLeft,
  onSwipeRight,
  leftLabel = 'Skip',
  rightLabel = 'Connect',
  leftIcon = 'close',
  rightIcon = 'person-add',
  leftAction = 'dismiss',
  rightAction = 'open',
  children,
}: {
  itemKey: string;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  leftLabel?: string;
  rightLabel?: string;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  leftAction?: SwipeAction;
  rightAction?: SwipeAction;
  children: ReactNode;
}) {
  const theme = useTheme();
  const { width: screenW } = useWindowDimensions();
  const swipeable = !!(onSwipeLeft || onSwipeRight);

  const translateX = useSharedValue(0);
  const committed = useSharedValue(0);

  useEffect(() => {
    translateX.set(0);
    committed.set(0);
  }, [itemKey, committed, translateX]);

  const fireLeft = () => onSwipeLeft?.();
  const fireRight = () => onSwipeRight?.();

  const pan = Gesture.Pan()
    .enabled(swipeable)
    .activeOffsetX([-20, 20])
    .failOffsetY([-18, 18])
    .onUpdate((e) => {
      if (committed.get()) return;
      const next = e.translationX;
      if (next < 0 && !onSwipeLeft) {
        translateX.set(next / 6);
        return;
      }
      if (next > 0 && !onSwipeRight) {
        translateX.set(next / 6);
        return;
      }
      translateX.set(next);
    })
    .onEnd((e) => {
      if (committed.get()) return;
      const goLeft = !!onSwipeLeft && (e.translationX < -SWIPE_THRESHOLD || e.velocityX < -SWIPE_VELOCITY);
      const goRight = !!onSwipeRight && (e.translationX > SWIPE_THRESHOLD || e.velocityX > SWIPE_VELOCITY);

      if (goLeft) {
        runOnJS(bump)();
        if (leftAction === 'dismiss') {
          committed.set(1);
          translateX.set(withTiming(-screenW, { duration: 220 }, (finished) => {
            if (finished) runOnJS(fireLeft)();
          }));
        } else {
          runOnJS(fireLeft)();
          translateX.set(withSpring(0, { damping: 18, stiffness: 220 }));
        }
        return;
      }
      if (goRight) {
        runOnJS(bump)();
        if (rightAction === 'dismiss') {
          committed.set(1);
          translateX.set(withTiming(screenW, { duration: 220 }, (finished) => {
            if (finished) runOnJS(fireRight)();
          }));
        } else {
          runOnJS(fireRight)();
          translateX.set(withSpring(0, { damping: 18, stiffness: 220 }));
        }
        return;
      }
      translateX.set(withSpring(0, { damping: 18, stiffness: 220 }));
    });

  const cardStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.get() },
      { rotateZ: `${interpolate(translateX.get(), [-screenW, 0, screenW], [-10, 0, 10])}deg` },
    ],
  }));

  const leftHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.get(), [-SWIPE_THRESHOLD, -24, 0], [1, 0.4, 0]),
  }));

  const rightHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.get(), [0, 24, SWIPE_THRESHOLD], [0, 0.4, 1]),
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={cardStyle}>
        {onSwipeLeft ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.hint, styles.hintRight, { borderColor: theme.accent }, leftHintStyle]}>
            <Ionicons name={leftIcon} size={16} color={theme.accent} />
            <AppText variant="caption" color={theme.accent}>
              {leftLabel}
            </AppText>
          </Animated.View>
        ) : null}
        {onSwipeRight ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.hint, styles.hintLeft, { borderColor: theme.success }, rightHintStyle]}>
            <Ionicons name={rightIcon} size={16} color={theme.success} />
            <AppText variant="caption" color={theme.success}>
              {rightLabel}
            </AppText>
          </Animated.View>
        ) : null}
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  hint: {
    position: 'absolute',
    top: Spacing.md,
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    borderWidth: 2,
    backgroundColor: 'transparent',
  },
  hintLeft: { left: Spacing.md },
  hintRight: { right: Spacing.md },
});
