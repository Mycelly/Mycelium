import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../theme';

export function Kicker({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[s.kicker, { color: t.colors.muted }]}>{children.toUpperCase()}</Text>;
}

export function Hero({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={[s.hero, { color: t.colors.text, fontFamily: t.fonts.display }]}>{children}</Text>;
}

export function Em({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={{ color: t.colors.tracker }}>{children}</Text>;
}

export function Sub({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[s.sub, { color: t.colors.muted }]}>{children}</Text>;
}

export function Figures({ items }: { items: [string, string][] }) {
  const t = useTheme();
  return (
    <View style={[s.big, { borderTopColor: t.colors.text, borderBottomColor: t.colors.separator }]}>
      {items.map(([n, label]) => (
        <View key={label}>
          <Text style={[s.bigNum, { color: t.colors.text, fontFamily: t.fonts.display }]}>{n}</Text>
          <Text style={[s.bigLbl, { color: t.colors.muted }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

export function H3({ children, first }: { children: string; first?: boolean }) {
  const t = useTheme();
  return <Text style={[s.h3, { color: t.colors.muted, marginTop: first ? 0 : 22 }]}>{children.toUpperCase()}</Text>;
}

export function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  const t = useTheme();
  return (
    <View style={s.barRow} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[s.barLbl, { color: t.colors.text }]} numberOfLines={1}>{label}</Text>
      <View style={[s.track, { backgroundColor: t.colors.track }]}>
        <View style={[s.fill, { backgroundColor: t.colors.tracker, width: `${max ? (value / max) * 100 : 0}%` }]} />
      </View>
      <Text style={[s.barNum, { color: t.colors.text }]}>{value}</Text>
    </View>
  );
}

interface LineProps { title: string; right: string; mono?: boolean; onPress?: () => void; sub?: string }

export function Line({ title, right, mono, onPress, sub }: LineProps) {
  const t = useTheme();
  const body = (
    <View style={[s.line, { borderBottomColor: t.colors.separator }]}>
      <View style={s.lineText}>
        <Text numberOfLines={1} style={[mono ? { fontFamily: t.fonts.mono, fontSize: 13 } : s.lineTitle, { color: t.colors.text }]}>{title}</Text>
        {sub ? <Text style={[s.lineRight, { color: t.colors.muted }]}>{sub}</Text> : null}
      </View>
      <Text style={[s.lineRight, { color: t.colors.muted }]}>{right}</Text>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      {body}
    </Pressable>
  );
}

export function Aside({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[s.note, { color: t.colors.muted, borderLeftColor: t.colors.separator }]}>{children}</Text>;
}

export const reportStyles = StyleSheet.create({
  content: { paddingHorizontal: 22, paddingTop: 4, paddingBottom: 32 },
  badge: { marginTop: 8, marginBottom: 14 },
});

const s = StyleSheet.create({
  kicker: { fontSize: 11, letterSpacing: 1.4, marginTop: 4 },
  hero: { fontSize: 30, lineHeight: 35, marginTop: 6, marginBottom: 6 },
  sub: { fontSize: 14, lineHeight: 20, marginBottom: 20 },
  big: { flexDirection: 'row', gap: 22, borderTopWidth: 2, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 12, marginBottom: 22 },
  bigNum: { fontSize: 30, fontVariant: ['tabular-nums'] },
  bigLbl: { fontSize: 12 },
  h3: { fontSize: 11, letterSpacing: 1.4, fontWeight: '600', marginBottom: 10 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  barLbl: { width: 96, fontSize: 14 },
  track: { flex: 1, height: 10 },
  fill: { height: 10 },
  barNum: { width: 28, fontSize: 14, textAlign: 'right', fontVariant: ['tabular-nums'] },
  line: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  lineText: { flex: 1, minWidth: 0 },
  lineTitle: { fontSize: 15 },
  lineRight: { fontSize: 13 },
  note: { fontSize: 12, lineHeight: 18, borderLeftWidth: 2, paddingLeft: 10, marginTop: 20 },
});
