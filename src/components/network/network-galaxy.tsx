import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';
import type { Constellation, NetworkEvent, User } from '@/data/types';
import { KIND_COLOR, KIND_ICON } from '@/services/matching/clustering';

import { NetworkNode } from './network-node';

const GOLDEN_ANGLE = 2.399963; // radians — phyllotaxis spacing for a "galaxy" spread
const CENTER_SIZE = 66;

/**
 * Galaxy: the viewer at center, their constellations arranged in an
 * ego-centric spiral. Node size grows with member count; the most relevant
 * clusters sit closest to center. Tap a constellation to zoom into its orbit.
 */
export function NetworkGalaxy({
  width,
  height,
  user,
  constellations,
  eventsByCluster,
  inviteMode,
  selectedCountFor,
  onSelect,
}: {
  width: number;
  height: number;
  user: User;
  constellations: Constellation[];
  eventsByCluster: Map<string, NetworkEvent[]>;
  inviteMode?: boolean;
  selectedCountFor?: (c: Constellation) => number;
  onSelect: (c: Constellation) => void;
}) {
  const theme = useTheme();
  const cx = width / 2;
  const cy = height / 2;
  // The three rings double as size tiers: large constellations ride the inner
  // ring, small ones the outer ring. Bands are label-safe (the outer band stays
  // inside the canvas so short outer labels don't clip).
  const innerBand = CENTER_SIZE / 2 + 50;
  const outerBand = Math.min(width, height) / 2 - 34;
  const bandR = [innerBand, (innerBand + outerBand) / 2, outerBand];

  // Smart tiering: once the network is big enough that absolute buckets would
  // actually populate the inner ring (a 10+ cluster exists), switch to fixed
  // size ranges — inner 10+, middle 5–9, outer <5. Until then, split the
  // clusters into relative thirds by size so the rings always look balanced.
  const useAbsolute = constellations.some((c) => c.memberIds.length >= 10);
  const tierOf = new Map<string, number>();
  if (useAbsolute) {
    constellations.forEach((c) =>
      tierOf.set(c.id, c.memberIds.length >= 10 ? 0 : c.memberIds.length >= 5 ? 1 : 2),
    );
  } else {
    const bySize = [...constellations].sort((a, b) => b.memberIds.length - a.memberIds.length);
    const n = bySize.length;
    bySize.forEach((c, rank) => tierOf.set(c.id, n ? Math.min(2, Math.floor((rank * 3) / n)) : 2));
  }

  const placed = constellations.map((c, i) => {
    const r = bandR[tierOf.get(c.id) ?? 2];
    const angle = i * GOLDEN_ANGLE - Math.PI / 2;
    const size = 44 + (Math.min(c.memberIds.length, 8) / 8) * 30;
    const color = theme[KIND_COLOR[c.kind]];
    return { c, i, x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle), size, color };
  });

  // Rings coincide with the size tiers, so bubbles sit on their ring.
  const ringRadii = bandR;

  return (
    <View style={[styles.canvas, { width, height }]}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        {/* Depth rings (behind the bubbles) */}
        {ringRadii.map((r) => (
          <Circle key={r} cx={cx} cy={cy} r={r} stroke={theme.border} strokeWidth={1} strokeDasharray="2 6" fill="none" />
        ))}
      </Svg>

      <NetworkNode
        x={cx}
        y={cy}
        size={CENTER_SIZE}
        color={theme.primary}
        avatarName={user.name}
        avatarUri={user.avatar}
        label="You"
        pulse
      />

      {placed.map(({ c, x, y, size, color, i }) => {
        const clusterEvents = eventsByCluster.get(c.id);
        const going = clusterEvents?.some((e) => e.attending);
        const inviteCount = selectedCountFor?.(c) ?? 0;
        return (
          <NetworkNode
            key={c.id}
            x={x}
            y={y}
            size={size}
            color={color}
            icon={KIND_ICON[c.kind]}
            count={c.memberIds.length}
            label={c.label}
            index={i + 1}
            draggable
            cornerBadge={
              inviteMode && inviteCount > 0
                ? { icon: 'checkmark', color: theme.primary, count: inviteCount }
                : clusterEvents
                  ? {
                      icon: going ? 'checkmark' : 'calendar',
                      color: going ? theme.attending : theme.event,
                      count: clusterEvents.length,
                    }
                  : undefined
            }
            onPress={() => onSelect(c)}
            accessibilityLabel={`${c.label}, ${c.memberIds.length} people${
              clusterEvents ? `, ${clusterEvents.length} events` : ''
            }`}
          />
        );
      })}

      {/* Ring guides repeated on the top layer so the orbital tracks stay
          visible over the bubbles. pointerEvents none keeps taps/drags working. */}
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        {ringRadii.map((r) => (
          <Circle key={r} cx={cx} cy={cy} r={r} stroke={theme.textTertiary} strokeWidth={0.75} opacity={0.2} fill="none" />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: { alignSelf: 'center' },
});
