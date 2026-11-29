// Lookups per clock hour, last 24 hours: 24 equal slots on a baseline, stacked by tracker category with
// "Other" on top, whole-pixel segments (no gaps, no slivers), time labels, tap a bar for that hour.
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';

import { useTheme } from '../theme';
import { categoryColor, otherColor } from '../theme/soft';
import { categoryLabel } from './data';
import { type HourSlot, hourLabel, num, stackPx } from './model';

/** Bottom to top. */
export const STACK = ['ads', 'analytics', 'social', 'fingerprinting'] as const;

interface Props {
  slots: HourSlot[];
  selected: number | null;
  onSelect: (i: number | null) => void;
  /** Slots marked under the baseline (e.g. hours with no lookups). */
  marked?: number[];
  height?: number;
}

export function HourChart({ slots, selected, onSelect, marked = [], height = 112 }: Props) {
  const t = useTheme();
  const c = t.colors;
  const max = Math.max(1, ...slots.map((s) => s.total));
  return (
    <View>
      <View style={[styles.bars, { height }]}>
        {slots.map((s, i) => {
          const px = s.total > 0 ? Math.max(2, Math.round((s.total / max) * height)) : 0;
          const values = [...STACK.map((k) => s.byCategory[k] ?? 0), s.other];
          const parts = stackPx(values, px);
          const colors = [...STACK.map((k) => categoryColor(k, t)), otherColor(t)];
          const dim = selected !== null && selected !== i;
          return (
            <Pressable
              key={s.start}
              onPress={() => onSelect(selected === i ? null : i)}
              accessibilityRole="button"
              accessibilityState={{ selected: selected === i }}
              accessibilityLabel={`${hourLabel(s.hour)} to ${hourLabel((s.hour + 1) % 24)}: ${s.total ? `${num(s.total)} lookups, ${num(s.trackers)} tracker lookups` : 'no lookups recorded'}`}
              style={styles.slot}
            >
              <View style={[styles.bar, { opacity: dim ? 0.35 : 1 }]}>
                {parts.map((p, k) => (p > 0 ? <View key={k} style={{ height: p, backgroundColor: colors[k] }} /> : null)).reverse()}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={[styles.baseline, { backgroundColor: c.muted }]} />
      <View style={styles.marks}>
        {slots.map((s, i) => (
          <View key={s.start} style={styles.slot}>
            {marked.includes(i) ? <View style={[styles.mark, { backgroundColor: c.muted }]} /> : null}
          </View>
        ))}
      </View>
      <View style={styles.labels}>
        {slots.map((s, i) => (
          <View key={s.start} style={styles.slot}>
            {s.hour % 6 === 0 ? (
              <Text style={[styles.label, i > 20 && styles.labelEnd, { color: c.muted, fontVariant: ['tabular-nums'] }]} numberOfLines={1}>{hourLabel(s.hour)}</Text>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

/** Colour key with 24-hour counts; "Other" = lookups that are not trackers. */
export function HourLegend({ slots }: { slots: HourSlot[] }) {
  const t = useTheme();
  const c = t.colors;
  const sum = (f: (s: HourSlot) => number) => slots.reduce((a, s) => a + f(s), 0);
  const items = [
    ...STACK.map((k) => ({ key: k, label: categoryLabel(k), n: sum((s) => s.byCategory[k] ?? 0), color: categoryColor(k, t) })),
    { key: 'other', label: 'Other', n: sum((s) => s.other), color: otherColor(t) },
  ].filter((x) => x.n > 0 || x.key === 'other');
  return (
    <View style={styles.legend}>
      {items.map((x) => (
        <View key={x.key} style={styles.legendItem} accessible accessibilityLabel={`${x.label}: ${num(x.n)}`}>
          <View style={[styles.swatch, { backgroundColor: x.color }]} />
          <Text style={[styles.legendText, { color: c.muted }]}>{x.label}</Text>
          <Text style={[styles.legendText, { color: c.text, fontVariant: ['tabular-nums'] }]}>{num(x.n)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end' },
  slot: { flex: 1, paddingHorizontal: 1.5 },
  bar: { justifyContent: 'flex-end', overflow: 'hidden', borderTopLeftRadius: 1.5, borderTopRightRadius: 1.5 },
  baseline: { height: StyleSheet.hairlineWidth * 2 },
  marks: { flexDirection: 'row', height: 6, alignItems: 'center' },
  mark: { height: 2, marginHorizontal: 1 },
  labels: { flexDirection: 'row', height: 14 },
  label: { position: 'absolute', left: 0, width: 44, fontSize: 11, lineHeight: 14 },
  labelEnd: { left: undefined, right: 0, textAlign: 'right' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  legendText: { fontSize: 13, lineHeight: 18 },
});
