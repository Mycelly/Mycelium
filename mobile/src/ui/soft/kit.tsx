// Shared building blocks for the three views: count-up number, segmented filter, search field, charts, copy.
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, StyleSheet, type TextStyle, View } from 'react-native';
import { Text, TextInput } from '../../theme/Text';
import Animated, { useAnimatedStyle, useReducedMotion } from 'react-native-reanimated';

import { useTheme } from '../../theme';
import { categoryColor, otherColor, softTokens, SPACE, TYPE } from '../../theme/soft';
import { useGrow } from './motion';

/** Number that counts up to `value` (about 0.7 s, ease-out). Shows the final value at once with Reduce Motion. */
export function CountUp({ value, style, suffix = '', maxScale = 1.3 }: { value: number; style?: TextStyle | TextStyle[]; suffix?: string; maxScale?: number }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const from = useRef(reduce ? value : 0);
  useEffect(() => {
    if (reduce) {
      from.current = value;
      setShown(value);
      return;
    }
    const start = from.current;
    const t0 = Date.now();
    let raf = 0;
    const step = () => {
      const p = Math.min(1, (Date.now() - t0) / 700);
      const v = Math.round(start + (value - start) * (1 - (1 - p) ** 3));
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value, reduce]);
  return (
    <Text style={style} maxFontSizeMultiplier={maxScale} numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={`${value.toLocaleString()}${suffix}`}>
      {`${shown.toLocaleString()}${suffix}`}
    </Text>
  );
}

/** iOS-style segmented control: equal segments that always fit, optional count under each label. */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string; count?: number }[]; onChange: (v: T) => void; dense?: boolean }) {
  const t = useTheme();
  const k = softTokens(t);
  const r = k.radius.control;
  return (
    <View style={[styles.seg, { backgroundColor: t.colors.track, borderRadius: r }]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.count === undefined ? o.label : `${o.label}, ${o.count}`}
            onPress={() => onChange(o.id)}
            style={({ pressed }) => [
              styles.segItem,
              { borderRadius: Math.max(2, r - 2), opacity: pressed ? 0.7 : 1 },
              on && [{ backgroundColor: t.colors.surface }, k.shadow, k.border ? { borderWidth: StyleSheet.hairlineWidth, borderColor: k.border } : null],
            ]}
          >
            <Text style={[styles.segText, { color: t.colors.text, fontWeight: on ? '600' : '500' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{o.label}</Text>
            {o.count !== undefined ? <Text style={[styles.segCount, { color: on ? t.colors.text : t.colors.muted }]} numberOfLines={1}>{o.count.toLocaleString('en-US')}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** "Sort: Lookups" button that opens an action sheet (iOS) or a simple dialog (Android). */
export function SortMenu<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  const t = useTheme();
  const k = softTokens(t);
  const current = options.find((o) => o.id === value)?.label ?? '';
  const open = () => {
    const labels = options.map((o) => o.label);
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ title: 'Sort by', options: [...labels, 'Cancel'], cancelButtonIndex: labels.length }, (i) => {
        if (i < labels.length) onChange(options[i].id);
      });
    } else {
      Alert.alert('Sort by', undefined, [...options.map((o) => ({ text: o.label, onPress: () => onChange(o.id) })), { text: 'Cancel', style: 'cancel' as const }]);
    }
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Sort by ${current}`} accessibilityHint="Opens sort options" onPress={open} hitSlop={6}
      style={({ pressed }) => [styles.sort, { borderRadius: k.radius.control, backgroundColor: t.colors.track, opacity: pressed ? 0.6 : 1 }]}>
      <SymbolView name="arrow.up.arrow.down" size={13} tintColor={t.colors.accent} fallback={<Text style={{ color: t.colors.accent }}>⇅</Text>} />
      <Text style={[styles.sortText, { color: t.colors.text }]} numberOfLines={1}>{current}</Text>
    </Pressable>
  );
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const t = useTheme();
  const c = t.colors;
  return (
    <View style={[styles.search, { backgroundColor: c.track, borderRadius: softTokens(t).radius.control }]}>
      <SymbolView name="magnifyingglass" size={15} tintColor={c.muted} fallback={<Text style={{ color: c.muted }}>⌕</Text>} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
        returnKeyType="search"
        style={[styles.searchInput, { color: c.text }]}
        accessibilityLabel={placeholder}
      />
    </View>
  );
}

/** Small uppercase label above a group. */
export function Eyebrow({ children, color }: { children: string; color?: string }) {
  const t = useTheme();
  return <Text style={[TYPE.caption, { color: color ?? t.colors.muted }]} accessibilityRole="header">{children}</Text>;
}

/** 24 stacked hourly bars by category (Detailed), drawn in once. Decorative for VoiceOver: the numbers are in text nearby. */
export function StackedHours({ hours, height = 96 }: { hours: { other: number; byCategory: Record<string, number> }[]; height?: number }) {
  const t = useTheme();
  const grow = useGrow(800);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: grow.get() }] }));
  const max = Math.max(1, ...hours.map((h) => h.other + Object.values(h.byCategory).reduce((a, b) => a + b, 0)));
  return (
    <Animated.View style={[styles.stack, { height, transformOrigin: 'bottom' }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {hours.map((h, i) => (
        <View key={i} style={styles.stackCol}>
          {h.other > 0 ? <View style={{ height: (h.other / max) * height, backgroundColor: otherColor(t), borderRadius: 1 }} /> : null}
          {Object.entries(h.byCategory).map(([cat, n]) => (
            <View key={cat} style={{ height: Math.max(2, (n / max) * height), backgroundColor: categoryColor(cat, t), borderRadius: 1 }} />
          ))}
        </View>
      ))}
    </Animated.View>
  );
}

/** One horizontal bar split by share, with a legend. */
export function ShareBar({ parts }: { parts: { key: string; label: string; value: number; color: string }[] }) {
  const t = useTheme();
  const grow = useGrow(700);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: grow.get() }] }));
  const total = Math.max(1, parts.reduce((a, p) => a + p.value, 0));
  return (
    <View style={{ gap: SPACE.s }}>
      <Animated.View style={[styles.share, { backgroundColor: t.colors.track, transformOrigin: 'left' }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {parts.map((p) => (p.value > 0 ? <View key={p.key} style={{ flex: p.value / total, backgroundColor: p.color }} /> : null))}
      </Animated.View>
      <View style={styles.legend}>
        {parts.map((p) => (
          <View key={p.key} style={styles.legendItem} accessible accessibilityLabel={`${p.label}: ${p.value}`}>
            <View style={[styles.legendDot, { backgroundColor: p.color }]} />
            <Text style={[TYPE.footnote, { color: t.colors.muted }]}>{`${p.label} ${p.value.toLocaleString()}`}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Copy to the clipboard with a light tap (Pro long-press). */
export async function copyText(text: string): Promise<void> {
  await Clipboard.setStringAsync(text);
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

/** Short "Copied" line that fades after 1.5 s. */
export function useToast(): [string | null, (s: string) => void] {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return [msg, (s: string) => {
    setMsg(s);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 1500);
  }];
}

const styles = StyleSheet.create({
  seg: { flexDirection: 'row', padding: 2, gap: 2 },
  segItem: { flex: 1, minHeight: 34, paddingHorizontal: 4, paddingVertical: 4, alignItems: 'center', justifyContent: 'center' },
  segText: { fontSize: 13, lineHeight: 17 },
  segCount: { fontSize: 11, lineHeight: 13, fontVariant: ['tabular-nums'] },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 36, alignSelf: 'flex-start' },
  sortText: { fontSize: 13, fontWeight: '600' },
  search: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, borderCurve: 'continuous', paddingHorizontal: 10, minHeight: 40 },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 8 },
  stack: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  stackCol: { flex: 1, justifyContent: 'flex-end', gap: 1 },
  share: { height: 10, borderRadius: 5, overflow: 'hidden', flexDirection: 'row' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: SPACE.m, rowGap: SPACE.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
});
