// Tracker lookups per clock hour, last 24 hours, on its own panel: refused (bottom) and got through (top),
// one faint gridline with its value, baseline, time labels, tap a bar for that hour. Other lookups are one number.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';

import { useTheme } from '../theme';
import { gridValue, type HourSlot, hourLabel, num, stackPx } from './model';

interface Props {
  slots: HourSlot[];
  /** Controlled selection (Pro); without it the chart keeps its own. */
  selected?: number | null;
  onSelect?: (i: number | null) => void;
  /** Slots marked under the baseline (e.g. hours with no lookups). */
  marked?: number[];
  height?: number;
  /** Hide the "other lookups" line (e.g. a single company's chart, where it means nothing). */
  hideOther?: boolean;
}

export function HourChart({ slots, selected: sel, onSelect, marked = [], height = 96, hideOther }: Props) {
  const t = useTheme();
  const c = t.colors;
  const [own, setOwn] = useState<number | null>(null);
  const selected = sel === undefined ? own : sel;
  const pick = (i: number | null) => (onSelect ? onSelect(i) : setOwn(i));
  const max = Math.max(0, ...slots.map((s) => s.trackers));
  const grid = gridValue(max);
  const refused = slots.reduce((a, s) => a + s.refused, 0);
  const trackers = slots.reduce((a, s) => a + s.trackers, 0);
  const other = slots.reduce((a, s) => a + s.other, 0);
  const s = selected === null ? null : slots[selected];
  const mono = { fontVariant: ['tabular-nums' as const] };

  return (
    <View style={[styles.panel, { backgroundColor: c.track }]}>
      <Text style={[styles.head, { color: c.muted }]} numberOfLines={2}>
        {s ? (
          <>
            <Text style={[mono, { color: c.text }]}>{`${hourLabel(s.hour)}–${hourLabel((s.hour + 1) % 24)}`}</Text>
            {s.trackers === 0 ? ' · no tracker lookups' : (
              <>
                {' · '}<Text style={[mono, { color: c.danger }]}>{num(s.trackers - s.refused)}</Text>{' got through · '}
                <Text style={[mono, { color: c.good }]}>{num(s.refused)}</Text>{' refused'}
              </>
            )}
          </>
        ) : trackers === 0 ? 'Last 24 hours' : 'Last 24 hours · tap a bar for that hour'}
      </Text>

      <View style={{ height }}>
        {max > 0 ? (
          <>
            <View style={[styles.grid, { bottom: Math.round((grid / max) * height), borderColor: c.separator }]} pointerEvents="none">
              <Text style={[styles.gridLabel, mono, { color: c.muted }]}>{num(grid)}</Text>
            </View>
            <View style={[styles.bars, { height }]}>
              {slots.map((x, i) => {
                const px = x.trackers > 0 ? Math.max(2, Math.round((x.trackers / max) * height)) : 0;
                const [r, g] = stackPx([x.refused, x.trackers - x.refused], px, 1);
                const dim = selected !== null && selected !== i;
                return (
                  <Pressable
                    key={x.start}
                    onPress={() => pick(selected === i ? null : i)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selected === i }}
                    accessibilityLabel={`${hourLabel(x.hour)} to ${hourLabel((x.hour + 1) % 24)}: ${x.trackers ? `${num(x.trackers - x.refused)} tracker lookups got through, ${num(x.refused)} refused` : 'no tracker lookups'}`}
                    style={[styles.slot, { height }]}
                  >
                    <View style={[styles.bar, { opacity: dim ? 0.35 : 1 }]}>
                      {g > 0 ? <View style={{ height: g, backgroundColor: c.danger }} /> : null}
                      {r > 0 ? <View style={{ height: r, backgroundColor: c.good }} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : (
          <View style={styles.empty}>
            <Text style={[styles.head, { color: c.muted, textAlign: 'center' }]}>No tracker lookups in the last 24 hours</Text>
          </View>
        )}
      </View>
      <View style={[styles.baseline, { backgroundColor: c.muted }]} />
      {marked.length ? (
        <View style={styles.marks}>
          {slots.map((x, i) => (
            <View key={x.start} style={styles.slot}>
              {marked.includes(i) ? <View style={[styles.mark, { backgroundColor: c.muted }]} /> : null}
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.labels}>
        {slots.map((x, i) => (
          <View key={x.start} style={styles.slot}>
            {(i % 6 === 0 && i <= slots.length - 8) || i === slots.length - 1 ? (
              <Text style={[styles.label, mono, i === slots.length - 1 && styles.labelEnd, { color: c.muted }]} numberOfLines={1}>
                {hourLabel(x.hour)}
              </Text>
            ) : null}
          </View>
        ))}
      </View>

      <View style={styles.legend}>
        <Key color={c.danger} label="Got through" n={trackers - refused} />
        <Key color={c.good} label="Refused" n={refused} />
        {hideOther ? null : <Text style={[styles.legendText, { color: c.muted }]}>{'Other lookups '}<Text style={[mono, { color: c.text }]}>{num(other)}</Text></Text>}
      </View>
    </View>
  );
}

function Key({ color, label, n }: { color: string; label: string; n: number }) {
  const c = useTheme().colors;
  return (
    <View style={styles.legendItem} accessible accessibilityLabel={`${label}: ${num(n)}`}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <Text style={[styles.legendText, { color: c.muted }]}>{label}</Text>
      <Text style={[styles.legendText, { color: c.text, fontVariant: ['tabular-nums'] }]}>{num(n)}</Text>
    </View>
  );
}

/** Room right of the bars for the gridline value. */
const GUTTER = 28;

const styles = StyleSheet.create({
  panel: { borderRadius: 12, borderCurve: 'continuous', padding: 12, gap: 0 },
  head: { fontSize: 13, lineHeight: 18, marginBottom: 12 },
  grid: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1 },
  gridLabel: { position: 'absolute', right: 0, top: -7, width: GUTTER - 4, textAlign: 'right', fontSize: 11, lineHeight: 14 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', marginRight: GUTTER },
  slot: { flex: 1, paddingHorizontal: 1.5, justifyContent: 'flex-end' },
  bar: { overflow: 'hidden', borderTopLeftRadius: 1.5, borderTopRightRadius: 1.5 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  baseline: { height: StyleSheet.hairlineWidth * 2, marginRight: GUTTER },
  marks: { flexDirection: 'row', height: 6, alignItems: 'center', marginRight: GUTTER },
  mark: { height: 2, marginHorizontal: 1 },
  labels: { flexDirection: 'row', height: 18, marginTop: 4, marginRight: GUTTER },
  label: { position: 'absolute', left: 0, width: 44, fontSize: 11, lineHeight: 14 },
  labelEnd: { left: undefined, right: 0, textAlign: 'right' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6, marginTop: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  legendText: { fontSize: 13, lineHeight: 18 },
});
