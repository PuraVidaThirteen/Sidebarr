import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';
import type { Constellation, NetworkEvent, Person, User } from '@/data/types';
import { KIND_COLOR } from '@/services/matching/clustering';
import type { NetworkTie } from '@/services/data/network';

import { NetworkNode } from './network-node';

const CENTER_SIZE = 60;
/** Individually-rendered people before the rest collapse into a +N node. */
export const ORBIT_TOP_N = 8;
/** Individually-rendered events on the outer ring before the rest collapse into +N. */
export const EVENT_ORBIT_TOP_N = 4;

export type OrbitMember = { person: Person; overall: number; tie: NetworkTie };

/**
 * Orbit: people inside one constellation on concentric rings. Distance from
 * center encodes relevance to the viewer right now (closer = more relevant).
 * Beyond ORBIT_TOP_N the remainder collapses into a tappable +N node so this
 * holds up at any network size.
 */
export function NetworkOrbit({
  width,
  height,
  user,
  constellation,
  members,
  events,
  inviteMode,
  selectedIds,
  onToggleSelect,
  onSelectPerson,
  onSelectEvent,
  onOverflow,
  onEventOverflow,
}: {
  width: number;
  height: number;
  user: User;
  constellation: Constellation;
  members: OrbitMember[];
  events: NetworkEvent[];
  inviteMode?: boolean;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  onSelectPerson: (p: Person) => void;
  onSelectEvent: (e: NetworkEvent) => void;
  onOverflow: () => void;
  onEventOverflow?: () => void;
}) {
  const theme = useTheme();
  const color = theme[KIND_COLOR[constellation.kind]];
  const tieBadge = (tie: NetworkTie) =>
    tie === 'connected'
      ? { icon: 'checkmark' as const, color: theme.success }
      : tie === 'requested'
        ? { icon: 'time' as const, color: theme.warning }
        : { icon: 'sparkles' as const, color: theme.primary };
  const cx = width / 2;
  const cy = height / 2;
  const maxR = Math.min(width, height) / 2 - 46;
  const innerR = CENTER_SIZE / 2 + 40;

  const shown = members.slice(0, ORBIT_TOP_N);
  const overflow = members.length - shown.length;
  const shownEvents = events.slice(0, EVENT_ORBIT_TOP_N);
  const eventOverflow = events.length - shownEvents.length;
  // People, then a few event bubbles, then +N nodes share angular slots
  // around the circle so nothing overlaps.
  const slots =
    shown.length + shownEvents.length + (eventOverflow > 0 ? 1 : 0) + (overflow > 0 ? 1 : 0);
  const angleAt = (k: number) => (k / Math.max(slots, 1)) * Math.PI * 2 - Math.PI / 2;

  const placed = shown.map((m, k) => {
    const rel = Math.max(0, Math.min(1, m.overall / 100));
    const r = maxR - rel * (maxR - innerR); // higher relevance → closer to center
    const angle = angleAt(k);
    const size = 34 + rel * 14;
    return { m, k, x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle), size };
  });

  // Events ride the outer ring — opportunities at the edge of the constellation.
  const placedEvents = shownEvents.map((e, j) => {
    const angle = angleAt(shown.length + j);
    return { e, x: cx + maxR * Math.cos(angle), y: cy + maxR * Math.sin(angle) };
  });

  const eventOverflowAngle = angleAt(shown.length + shownEvents.length);
  const overflowAngle = angleAt(shown.length + shownEvents.length + (eventOverflow > 0 ? 1 : 0));
  const ringRadii = [innerR, (innerR + maxR) / 2, maxR];

  return (
    <View style={[styles.canvas, { width, height }]}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        {ringRadii.map((r) => (
          <Circle key={r} cx={cx} cy={cy} r={r} stroke={theme.border} strokeWidth={1} strokeDasharray="2 6" fill="none" />
        ))}
        <Circle cx={cx} cy={cy} r={innerR} stroke={color} strokeWidth={1.5} opacity={0.25} fill="none" />
      </Svg>

      <NetworkNode
        x={cx}
        y={cy}
        size={CENTER_SIZE}
        color={color}
        avatarName={user.name}
        avatarUri={user.avatar}
        label="You"
        pulse
      />

      {placed.map(({ m, x, y, size, k }) => (
        <NetworkNode
          key={m.person.id}
          x={x}
          y={y}
          size={size}
          color={color}
          avatarName={m.person.name}
          avatarUri={m.person.avatar}
          label={m.person.name.split(' ')[0]}
          cornerBadge={tieBadge(m.tie)}
          selected={inviteMode && selectedIds?.has(m.person.id)}
          index={k + 1}
          draggable
          onPress={() => (inviteMode ? onToggleSelect?.(m.person.id) : onSelectPerson(m.person))}
          accessibilityLabel={`${m.person.name}, ${m.tie}, ${m.overall}% match`}
        />
      ))}

      {placedEvents.map(({ e, x, y }, j) => {
        const hue = e.attending ? theme.attending : theme.event;
        return (
          <NetworkNode
            key={e.id}
            x={x}
            y={y}
            size={42}
            color={hue}
            avatarName={e.title}
            avatarUri={e.cover}
            label={e.title}
            cornerBadge={{ icon: e.attending ? 'checkmark' : 'calendar', color: hue }}
            index={shown.length + j + 1}
            draggable
            onPress={() => onSelectEvent(e)}
            accessibilityLabel={`Event: ${e.title}${e.attending ? ', attending' : ''}`}
          />
        );
      })}

      {eventOverflow > 0 ? (
        <NetworkNode
          x={cx + maxR * Math.cos(eventOverflowAngle)}
          y={cy + maxR * Math.sin(eventOverflowAngle)}
          size={40}
          color={theme.event}
          icon="calendar"
          count={eventOverflow}
          label="events"
          dimmed
          index={shown.length + shownEvents.length + 1}
          onPress={onEventOverflow}
          accessibilityLabel={`${eventOverflow} more events — show all`}
        />
      ) : null}

      {overflow > 0 ? (
        <NetworkNode
          x={cx + maxR * Math.cos(overflowAngle)}
          y={cy + maxR * Math.sin(overflowAngle)}
          size={40}
          color={theme.textTertiary}
          icon="people"
          count={overflow}
          label="more"
          dimmed
          index={shown.length + shownEvents.length + (eventOverflow > 0 ? 2 : 1)}
          onPress={onOverflow}
          accessibilityLabel={`${overflow} more people — show all`}
        />
      ) : null}

      {/* Ring guides on the top layer so the relevance tracks read over the
          bubbles. pointerEvents none keeps taps/drags working. */}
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
