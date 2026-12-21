import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg';

import { AppText } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { RelevanceScore } from '@/data/types';

/** Extra width on each side, so the longest side label isn't cut off. */
const LABEL_ROOM = 28;

const SHORT_LABEL: Record<string, string> = {
  interests: 'Interests',
  mutuals: 'Mutuals',
  proximity: 'Proximity',
  activity: 'Activity',
  opportunity: 'Fit',
};

/**
 * Five-axis relevance radar, drawn directly as an SVG polygon (no charting lib).
 * Live axes plot their score; "coming soon" axes collapse to center and are
 * clearly labeled in the legend rather than showing a fabricated value.
 */
export function PersonRelevanceRadar({ score, size = 220, color }: { score: RelevanceScore; size?: number; color: string }) {
  const theme = useTheme();
  const axes = score.axes;
  const n = axes.length;
  const cx = size / 2;
  const cy = size / 2;
  const R = size / 2 - 30; // margin for labels

  const angleFor = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const point = (i: number, radius: number) => {
    const a = angleFor(i);
    return { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) };
  };
  const toStr = (pts: { x: number; y: number }[]) => pts.map((p) => `${p.x},${p.y}`).join(' ');

  const gridLevels = [0.25, 0.5, 0.75, 1];
  const dataPts = axes.map((ax, i) => point(i, Math.max(ax.value, 0) * R));

  return (
    <View style={styles.wrap}>
      <Svg
        width={size + LABEL_ROOM * 2}
        height={size}
        viewBox={`${-LABEL_ROOM} 0 ${size + LABEL_ROOM * 2} ${size}`}>
        {/* Concentric polygon web */}
        {gridLevels.map((lvl) => (
          <Polygon
            key={lvl}
            points={toStr(axes.map((_, i) => point(i, lvl * R)))}
            stroke={theme.border}
            strokeWidth={1}
            fill="none"
          />
        ))}
        {/* Scale up the top spoke (0 → 100%), like a classic radar */}
        <SvgText x={cx - 5} y={cy + 3} fontSize={8} fill={theme.textTertiary} textAnchor="end">
          0
        </SvgText>
        {gridLevels.map((lvl) => (
          <SvgText
            key={`scale-${lvl}`}
            x={cx - 5}
            y={cy - lvl * R + 3}
            fontSize={8}
            fill={theme.textTertiary}
            textAnchor="end">
            {Math.round(lvl * 100)}
          </SvgText>
        ))}
        {/* Spokes */}
        {axes.map((ax, i) => {
          const p = point(i, R);
          return <Line key={ax.key} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke={theme.border} strokeWidth={1} />;
        })}
        {/* Data polygon (soon axes sit at center) */}
        <Polygon points={toStr(dataPts)} fill={color} fillOpacity={0.28} stroke={color} strokeWidth={2.5} />
        {dataPts.map((p, i) =>
          axes[i].status === 'live' ? <Circle key={i} cx={p.x} cy={p.y} r={3.5} fill={color} /> : null,
        )}
        {/* Axis labels */}
        {axes.map((ax, i) => {
          const p = point(i, R + 14);
          const a = angleFor(i);
          const anchor = Math.cos(a) > 0.3 ? 'start' : Math.cos(a) < -0.3 ? 'end' : 'middle';
          return (
            <SvgText
              key={ax.key}
              x={p.x}
              y={p.y + 3}
              fontSize={10}
              fontWeight="600"
              fill={ax.status === 'live' ? theme.textSecondary : theme.textTertiary}
              textAnchor={anchor}>
              {SHORT_LABEL[ax.key] ?? ax.label}
            </SvgText>
          );
        })}
      </Svg>

      <View style={styles.legend}>
        {axes.map((ax) => (
          <View key={ax.key} style={styles.legendRow}>
            <View style={[styles.dot, { backgroundColor: ax.status === 'live' ? color : theme.textTertiary }]} />
            <AppText variant="footnote" tone={ax.status === 'live' ? 'default' : 'tertiary'} style={styles.legendLabel}>
              {ax.label}
            </AppText>
            {ax.status === 'live' ? (
              <AppText variant="footnote" tone="secondary">
                {Math.round(ax.value * 100)}%
              </AppText>
            ) : (
              <View style={[styles.soon, { backgroundColor: theme.surfaceSunken }]}>
                <AppText variant="caption" tone="tertiary">
                  Coming soon
                </AppText>
              </View>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: Spacing.lg },
  legend: { alignSelf: 'stretch', gap: Spacing.sm },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendLabel: { flex: 1 },
  soon: { paddingHorizontal: Spacing.sm, paddingVertical: 2, borderRadius: Radius.sm },
});
