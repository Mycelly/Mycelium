import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { categoryColors, useTheme } from '../../theme';

export function Pill({ children, color, border }: { children: string; color: string; border: string }) {
  const t = useTheme();
  return <Text style={[s.pill, { color, borderColor: border, fontFamily: t.fonts.mono }]}>{children}</Text>;
}

export function Tiles({ items }: { items: { n: string; label: string; hi?: boolean }[] }) {
  const t = useTheme();
  const c = t.colors;
  return (
    <View style={s.tiles}>
      {items.map((i) => (
        <View key={i.label} style={[s.tile, { backgroundColor: c.surface, borderColor: c.separator, borderRadius: t.radius }]}>
          <Text style={[s.tileNum, { color: i.hi ? c.accent : '#ffffff', fontFamily: t.fonts.mono }]}>{i.n}</Text>
          <Text style={[s.tileLbl, { color: c.muted }]}>{i.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function Lbl({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[s.lbl, { color: t.colors.muted }]}>{children.toUpperCase()}</Text>;
}

export function Segments({ items }: { items: { category: string; hits: number }[] }) {
  const t = useTheme();
  const color = (cat: string) => categoryColors[cat] ?? t.colors.muted;
  return (
    <>
      <View style={[s.seg, { backgroundColor: t.colors.track }]}>
        {items.map((i) => <View key={i.category} style={{ flex: i.hits, backgroundColor: color(i.category) }} />)}
      </View>
      <View style={s.legend}>
        {items.map((i) => (
          <View key={i.category} style={s.legendItem}>
            <View style={[s.legendDot, { backgroundColor: color(i.category) }]} />
            <Text style={[s.legendText, { color: t.colors.muted }]}>{`${i.category} ${i.hits}`}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

export function Log({ children }: { children: ReactNode }) {
  const t = useTheme();
  const rows = Children.toArray(children);
  return (
    <View style={[s.log, { borderColor: t.colors.separator, borderRadius: t.radius }]}>
      {rows.map((r, i) => (
        <View key={i} style={i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.track } : undefined}>{r}</View>
      ))}
    </View>
  );
}

interface LogRowProps { ts: string; text: string; right: string; rightColor?: string; onPress?: () => void }

export function LogRow({ ts, text, right, rightColor, onPress }: LogRowProps) {
  const t = useTheme();
  const mono = { fontFamily: t.fonts.mono, fontSize: 12 };
  const body = (
    <View style={s.row}>
      <Text style={[mono, s.ts, { color: t.colors.faint }]}>{ts}</Text>
      <Text style={[mono, s.d, { color: t.colors.text }]} numberOfLines={1} ellipsizeMode="middle">{text}</Text>
      <Text style={[mono, { color: rightColor ?? t.colors.accent }]}>{right}</Text>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ backgroundColor: pressed ? t.colors.surface : 'transparent' })}>
      {body}
    </Pressable>
  );
}

export function CNote({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[s.note, { color: t.colors.muted }]}>{children}</Text>;
}

export const consoleStyles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 2, paddingBottom: 32 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 6, marginBottom: 12 },
  gap: { height: 16 },
});

const s = StyleSheet.create({
  pill: { fontSize: 11, borderWidth: 1, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  tiles: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  tile: { flex: 1, borderWidth: 1, padding: 10 },
  tileNum: { fontSize: 22, fontVariant: ['tabular-nums'] },
  tileLbl: { fontSize: 11 },
  lbl: { fontSize: 11, letterSpacing: 1, marginBottom: 6 },
  seg: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', marginBottom: 6 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 2 },
  legendText: { fontSize: 11 },
  log: { borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 7 },
  ts: { width: 40 },
  d: { flex: 1, minWidth: 0 },
  note: { fontSize: 11, lineHeight: 17, marginTop: 14 },
});
