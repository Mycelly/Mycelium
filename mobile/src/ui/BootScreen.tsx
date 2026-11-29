// Shown while saved settings load: the chosen design (Soft or Pixel) in light or dark, instead of a white screen.
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';

import type { Theme } from '../theme';
import { Sprite } from './pixel/Sprite';

export function BootScreen({ t }: { t: Theme }) {
  const c = t.colors;
  if (t.design === 'pixel') {
    return (
      <View style={[styles.root, { backgroundColor: c.bg }]} accessibilityLabel="Mycelium is loading">
        <View style={styles.creature}>
          <Sprite name="creature_01_s4" x={0} y={0} anchored={false} />
        </View>
        <Text style={[styles.pixTitle, { color: c.text, fontFamily: t.fonts.display }]}>MYCELIUM</Text>
        <Text style={[styles.pixSub, { color: c.muted, fontFamily: t.fonts.display }]}>Loading…</Text>
      </View>
    );
  }
  return (
    <View style={[styles.root, { backgroundColor: c.bg }]} accessibilityLabel="Mycelium is loading">
      <Image source={require('../../assets/images/icon.png')} style={styles.icon} />
      <Text style={[styles.title, { color: c.text }]}>Mycelium</Text>
      <ActivityIndicator color={c.muted} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  icon: { width: 88, height: 88, borderRadius: 20, borderCurve: 'continuous' },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.4 },
  creature: { width: 52, height: 60 },
  pixTitle: { fontSize: 28, letterSpacing: 2 },
  pixSub: { fontSize: 15 },
});
