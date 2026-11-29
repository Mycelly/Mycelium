// Settings > Appearance: theme (with its palette as swatches), font, density, corners, a live preview and Reset.
// Every change applies to the whole app at once and is remembered.
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme';
import { FONT_CHOICES, PALETTES, resolveTheme, THEME_CHOICES } from '../../theme/palettes';
import { categoryColor, otherColor, softTokens, SPACE, TYPE } from '../../theme/soft';
import { Text } from '../../theme/Text';
import { LOOK_DEFAULTS, usePrefs } from '../prefs';
import { Card } from './Card';
import { Segmented } from './kit';
import { ListCard, ListRow } from './parts';

const CATS = ['ads', 'analytics', 'social', 'fingerprinting'] as const;
const CAT_NAME: Record<string, string> = { ads: 'Ads', analytics: 'Analytics', social: 'Social', fingerprinting: 'Fingerprinting' };

/** Swatches of one theme in editor order: bg, surface, text, accent, got-through, then the categories. */
function Swatches({ id }: { id: keyof typeof PALETTES }) {
  const t = useTheme();
  const p = PALETTES[id].p;
  const r = t.corners === 'sharp' ? 1 : 3;
  return (
    <View style={[styles.swatches, { borderColor: t.colors.separator, borderRadius: r + 2 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[p.bg, p.surface, p.text, p.accent, p.through, p.analytics, p.social, p.ads, p.fingerprinting].map((x, i) => (
        <View key={i} style={[styles.swatch, { backgroundColor: x, borderRadius: r }]} />
      ))}
    </View>
  );
}

/** Words and marks only, no numbers: the real screens are the full preview. */
function Preview() {
  const t = useTheme();
  const c = t.colors;
  const k = softTokens(t);
  return (
    <Card style={{ gap: SPACE.s + 2 }} accessibilityLabel="Preview of the current appearance">
      <Text style={[TYPE.title, { color: c.text }]}>Preview</Text>
      <View style={styles.previewRow}>
        <View style={[styles.mark, { backgroundColor: c.danger }]} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.domain, { color: c.text, fontFamily: t.fonts.mono }]} numberOfLines={1}>tracker.example</Text>
          <Text style={[TYPE.footnote, { color: c.muted }]}>Got through · ads</Text>
        </View>
        <View style={[styles.btn, { backgroundColor: c.accent, borderRadius: k.radius.control }]}>
          <Text style={[TYPE.footnote, { color: c.onAccent, fontWeight: '600' }]}>Block</Text>
        </View>
      </View>
      <View style={styles.previewRow}>
        <View style={[styles.mark, { backgroundColor: 'transparent' }]} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.domain, { color: c.text, fontFamily: t.fonts.mono }]} numberOfLines={1}>refused.example</Text>
          <Text style={[TYPE.footnote, { color: c.muted }]}>Refused · stays neutral</Text>
        </View>
      </View>
      <View style={styles.legend}>
        {CATS.map((x) => (
          <View key={x} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: categoryColor(x, t) }]} />
            <Text style={[TYPE.footnote, { color: c.muted }]}>{CAT_NAME[x]}</Text>
          </View>
        ))}
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: otherColor(t) }]} />
          <Text style={[TYPE.footnote, { color: c.muted }]}>Other</Text>
        </View>
      </View>
    </Card>
  );
}

export function AppearanceSettings() {
  const t = useTheme();
  const c = t.colors;
  const prefs = usePrefs();
  const changed = prefs.theme !== LOOK_DEFAULTS.theme || prefs.font !== LOOK_DEFAULTS.font || prefs.density !== LOOK_DEFAULTS.density || prefs.corners !== LOOK_DEFAULTS.corners;
  const check = <SymbolView name="checkmark" size={16} tintColor={c.accent} weight="semibold" fallback={<Text style={{ color: c.accent, fontSize: 16 }}>✓</Text>} />;
  const label = (s: string) => <Text style={[TYPE.footnote, styles.label, { color: c.muted }]}>{s}</Text>;
  return (
    <>
      <Preview />
      <View style={styles.group}>
        {label('Theme')}
        <ListCard>
          {THEME_CHOICES.map((x) => {
            const shown = x.id === 'system' ? resolveTheme('system', t.dark) : x.id;
            return (
              <ListRow
                key={x.id}
                title={x.name}
                subtitle={x.id === 'system' ? 'Graphite when dark, Paper when light' : undefined}
                right={<View style={styles.right}><Swatches id={shown} />{prefs.theme === x.id ? check : <View style={styles.checkSpace} />}</View>}
                selected={prefs.theme === x.id}
                onPress={() => prefs.setTheme(x.id)}
              />
            );
          })}
        </ListCard>
      </View>
      <View style={styles.group}>
        {label('Font')}
        <Segmented value={prefs.font} onChange={prefs.setFont} options={FONT_CHOICES.map((f) => ({ id: f.id, label: f.name }))} />
        <Text style={[TYPE.footnote, { color: c.muted }]}>{FONT_CHOICES.find((f) => f.id === prefs.font)?.hint}</Text>
      </View>
      <View style={styles.group}>
        {label('Density')}
        <Segmented value={prefs.density} onChange={prefs.setDensity} options={[{ id: 'comfortable', label: 'Comfortable' }, { id: 'compact', label: 'Compact' }]} />
      </View>
      <View style={styles.group}>
        {label('Corners')}
        <Segmented value={prefs.corners} onChange={prefs.setCorners} options={[{ id: 'soft', label: 'Soft' }, { id: 'sharp', label: 'Sharp' }]} />
      </View>
      <Pressable accessibilityRole="button" disabled={!changed} onPress={prefs.resetLook} hitSlop={8} style={({ pressed }) => [styles.reset, { opacity: !changed ? 0.4 : pressed ? 0.6 : 1 }]}>
        <Text style={[TYPE.callout, { color: c.accent, fontWeight: '600' }]}>Reset appearance</Text>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: 6 },
  label: { fontWeight: '600', paddingHorizontal: 4 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkSpace: { width: 16 },
  swatches: { flexDirection: 'row', gap: 2, padding: 2, borderWidth: StyleSheet.hairlineWidth },
  swatch: { width: 11, height: 18 },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: { width: 3, alignSelf: 'stretch', borderRadius: 2 },
  domain: { fontSize: 14, lineHeight: 19 },
  btn: { paddingHorizontal: 14, minHeight: 32, justifyContent: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  reset: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' },
});
