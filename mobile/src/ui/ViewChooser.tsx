// "How do you want to see it?": first open (once, also for existing users) and Settings > Appearance.
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme, type ViewId, VIEWS } from '../theme';
import { categoryColor, softTokens, SPACE, TYPE } from '../theme/soft';
import { usePrefs } from './prefs';
import { DotMatrix } from './soft/DotMatrix';
import { enter } from './soft/motion';
import { SoftButton } from './soft/parts';

const W = 76;
const H = 112;

/** Wireframe of each view's Home, drawn with plain shapes in the current light/dark colours. */
function Mini({ id }: { id: ViewId }) {
  const t = useTheme();
  const c = t.colors;
  const k = softTokens(t);
  const line = (w: number | `${number}%`, h = 3, color = c.faint) => <View style={{ width: w, height: h, borderRadius: h / 2, backgroundColor: color }} />;
  const frame = [styles.mini, { backgroundColor: c.bg, borderColor: c.separator }];
  if (id === 'simple') {
    return (
      <View style={frame}>
        <View style={[styles.miniCard, { backgroundColor: k.heroCard.bg, alignItems: 'flex-start', gap: 4 }, k.shadow]}>
          <View style={{ width: 30, height: 14, borderRadius: 3, backgroundColor: c.text }} />
          <View style={styles.miniBars}>{[3, 5, 2, 6, 4, 7, 5, 8].map((h, i) => <View key={i} style={{ width: 2, height: h, backgroundColor: i === 7 ? c.accent : k.heroCard.bar }} />)}</View>
        </View>
        <View style={[styles.miniCard, { backgroundColor: c.surface, gap: 4 }]}>{line('80%')}{line('60%')}</View>
        <View style={{ height: 12, borderRadius: 6, backgroundColor: c.accent, marginTop: 'auto' }} />
      </View>
    );
  }
  if (id === 'detailed') {
    return (
      <View style={frame}>
        <View style={[styles.miniCard, { backgroundColor: k.heroCard.bg, gap: 4 }, k.shadow]}>
          {line(22, 6, c.text)}
          <View style={styles.miniBars}>{[4, 7, 3, 9, 6, 10, 5, 8].map((h, i) => <View key={i} style={{ width: 3, height: h, backgroundColor: i % 3 === 0 ? categoryColor('social', t) : categoryColor('analytics', t) }} />)}</View>
        </View>
        <View style={{ flexDirection: 'row', gap: 3 }}>{[16, 14, 18].map((w, i) => <View key={i} style={{ width: w, height: 6, borderRadius: 3, backgroundColor: i === 0 ? c.text : c.surface }} />)}</View>
        {[0, 1, 2].map((i) => <View key={i} style={[styles.miniRow, { backgroundColor: c.surface }]}>{line(8, 8, i === 0 ? c.danger : c.faint)}{line('55%')}</View>)}
      </View>
    );
  }
  return (
    <View style={[frame, { gap: 3 }]}>
      <View style={{ height: 8, borderRadius: 3, backgroundColor: c.track }} />
      <View style={{ flexDirection: 'row', gap: 3 }}>{[0, 1, 2].map((i) => <View key={i} style={{ flex: 1, height: 14, borderRadius: 3, backgroundColor: c.surface }} />)}</View>
      {Array.from({ length: 9 }, (_, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 3, alignItems: 'center' }}>
          {line(6, 2, c.muted)}
          {line(i % 3 === 0 ? 34 : 28 + (i % 4) * 4, 2, i % 4 === 1 ? c.danger : c.text)}
        </View>
      ))}
    </View>
  );
}

/** The three view cards. `compact`: one row of three small cards (Settings); otherwise full-width cards (first open). */
export function ViewCards({ value, onChange, compact }: { value: ViewId; onChange: (v: ViewId) => void; compact?: boolean }) {
  const t = useTheme();
  const c = t.colors;
  const k = softTokens(t);
  return (
    <View style={compact ? styles.rowWrap : { gap: SPACE.s + 4 }} accessibilityRole="radiogroup">
      {VIEWS.map((v, i) => {
        const on = v.id === value;
        return (
          <Animated.View key={v.id} entering={enter(i + 1)} style={compact ? styles.flex : undefined}>
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${v.name}. ${v.hint}`}
              onPress={() => onChange(v.id)}
              style={({ pressed }) => [
                compact ? styles.small : styles.card,
                { backgroundColor: c.surface, borderRadius: k.radius.card, borderColor: on ? c.accent : k.border ?? 'transparent', opacity: pressed ? 0.85 : 1 },
                k.shadow,
              ]}
            >
              <Mini id={v.id} />
              {compact ? (
                <View style={styles.smallText}>
                  <Text style={[TYPE.headline, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{v.name}</Text>
                  <Text style={[TYPE.footnote, { color: c.muted, textAlign: 'center' }]} numberOfLines={3}>{v.hint}</Text>
                </View>
              ) : (
                <View style={styles.cardText}>
                  <View style={styles.cardHead}>
                    <Text style={[TYPE.headline, { color: c.text, flex: 1 }]}>{v.name}</Text>
                    <SymbolView
                      name={on ? 'checkmark.circle.fill' : 'circle'}
                      size={22}
                      tintColor={on ? c.accent : c.faint}
                      fallback={<Text style={{ color: on ? c.accent : c.faint, fontSize: 18 }}>{on ? '●' : '○'}</Text>}
                    />
                  </View>
                  <Text style={[TYPE.callout, { color: c.muted }]}>{v.hint}</Text>
                  {v.id === 'simple' ? <Text style={[TYPE.footnote, { color: c.accent, fontWeight: '600' }]}>Recommended</Text> : null}
                </View>
              )}
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

/** Full-screen chooser shown once. Nothing here touches data; it only saves the view. */
export function ViewChooserScreen() {
  const t = useTheme();
  const c = t.colors;
  const prefs = usePrefs();
  const insets = useSafeAreaInsets();
  const [pick, setPick] = useState<ViewId>(prefs.view);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={[styles.screen, { paddingTop: insets.top + SPACE.l, paddingBottom: insets.bottom + SPACE.l }]}>
        <Animated.View entering={enter(0)} style={{ gap: SPACE.s }}>
          <View style={styles.texture}><DotMatrix cols={12} rows={3} dot={4} gap={6} color={c.accent} /></View>
          <Text style={[TYPE.largeTitle, { color: c.text }]} accessibilityRole="header">How do you want to see it?</Text>
          <Text style={[TYPE.body, { color: c.muted }]}>Same lookups and the same controls in every view. You can change this any time in Settings.</Text>
        </Animated.View>
        <ViewCards value={pick} onChange={setPick} />
        <SoftButton label="Continue" primary onPress={() => prefs.setView(pick)} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: SPACE.m, gap: SPACE.l },
  flex: { flex: 1 },
  rowWrap: { flexDirection: 'row', gap: SPACE.s },
  small: { alignItems: 'center', gap: SPACE.s, padding: SPACE.s, paddingBottom: SPACE.s + 2, borderWidth: 2, borderCurve: 'continuous' },
  smallText: { alignItems: 'center', gap: 2 },
  texture: { opacity: 0.5, marginBottom: SPACE.s },
  card: { flexDirection: 'row', gap: SPACE.m, padding: SPACE.m - 4, borderCurve: 'continuous', borderWidth: 2, alignItems: 'center' },
  cardText: { flex: 1, gap: SPACE.xs },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  mini: { width: W, height: H, borderRadius: 12, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, padding: 6, gap: 5, overflow: 'hidden' },
  miniCard: { borderRadius: 6, padding: 5 },
  miniBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 10 },
  miniRow: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 4, padding: 4 },
});
