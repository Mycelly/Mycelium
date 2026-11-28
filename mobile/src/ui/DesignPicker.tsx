// Design switcher for every design's Settings: one small preview per design, same data behind all of them.
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { DESIGNS, type DesignId, makeTheme, useTheme } from '../theme';
import { pixTokens } from '../theme/pixel';
import { softTokens } from '../theme/soft';
import { SOURCES } from './pixel/sources';
import { usePrefs } from './prefs';

const W = 72;
const H = 116;

function Mini({ id, dark }: { id: DesignId; dark: boolean }) {
  const c = makeTheme(id, dark).colors;
  if (id === 'pixel') {
    const k = pixTokens(dark);
    return (
      <View style={[styles.mini, { backgroundColor: c.bg, borderWidth: 2, borderColor: k.border, borderRadius: 0 }]}>
        <Image source={SOURCES.sky_day} style={[styles.abs, { width: W, height: 135 }]} resizeMode="cover" />
        <Image source={SOURCES.terrain} style={[styles.abs, { width: W, height: 135, top: -14 }]} resizeMode="cover" />
        <View style={[styles.pixBar, { backgroundColor: c.surface, borderTopColor: k.border }]} />
      </View>
    );
  }
  if (id === 'soft') {
    const k = softTokens(dark);
    return (
      <View style={[styles.mini, { backgroundColor: c.bg }]}>
        <View style={[styles.softHero, { backgroundColor: k.hero }]}>
          {[5, 9, 4, 12, 7, 10].map((h, i) => <View key={i} style={{ width: 2, height: h, backgroundColor: i === 5 ? c.accent : k.heroLine }} />)}
        </View>
        <View style={[styles.softCard, { backgroundColor: c.surface }]} />
        <View style={[styles.softCard, { backgroundColor: c.surface, height: 14 }]} />
        <View style={[styles.softBar, { backgroundColor: k.hero }]} />
      </View>
    );
  }
  return (
    <View style={[styles.mini, { backgroundColor: c.bg }]}>
      <View style={[styles.natTitle, { backgroundColor: c.text }]} />
      <View style={[styles.natGroup, { backgroundColor: c.surface }]}>
        {[0, 1, 2].map((i) => <View key={i} style={[styles.natRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.separator }]}><View style={[styles.natDot, { backgroundColor: c.accent }]} /></View>)}
      </View>
      <View style={[styles.natBar, { backgroundColor: c.surface, borderTopColor: c.separator }]} />
    </View>
  );
}

export function DesignPicker() {
  const t = useTheme();
  const prefs = usePrefs();
  const c = t.colors;
  return (
    <View style={styles.row}>
      {DESIGNS.filter((d) => d.ready).map((d) => {
        const on = prefs.design === d.id;
        return (
          <Pressable
            key={d.id}
            accessibilityRole="button"
            accessibilityLabel={`${d.name} design. ${d.hint}`}
            accessibilityState={{ selected: on }}
            onPress={() => prefs.setDesign(d.id)}
            style={[styles.card, { borderColor: on ? c.accent : 'transparent', borderRadius: t.radius ? 16 : 0 }]}
          >
            <Mini id={d.id} dark={t.dark} />
            <Text style={[styles.name, { color: on ? c.accent : c.text, fontFamily: d.id === 'pixel' ? t.fonts.display : undefined }]} numberOfLines={1}>{d.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  card: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 8, borderWidth: 2 },
  mini: { width: W, height: H, borderRadius: 12, overflow: 'hidden', padding: 6, gap: 5 },
  abs: { position: 'absolute', left: 0, top: 0 },
  pixBar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 12, borderTopWidth: 2 },
  softHero: { height: 34, borderRadius: 8, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', padding: 5 },
  softCard: { height: 22, borderRadius: 8 },
  softBar: { position: 'absolute', left: 8, right: 8, bottom: 5, height: 12, borderRadius: 6 },
  natTitle: { width: 34, height: 6, borderRadius: 2, marginTop: 4 },
  natGroup: { borderRadius: 6, overflow: 'hidden' },
  natRow: { height: 14, justifyContent: 'center', paddingLeft: 5 },
  natDot: { width: 5, height: 5, borderRadius: 3 },
  natBar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 12, borderTopWidth: StyleSheet.hairlineWidth },
  name: { fontSize: 14, fontWeight: '600' },
});
