import { StyleSheet, Text, View } from 'react-native';

import { SCENE } from './atlas';
import type { Scene } from './scene';
import { Sprite } from './Sprite';

const [W, H] = SCENE.world;

/** Still island scene: sky, room, jar with floating islands, creatures (This phone / apps) and their parasites. */
export function PixelScene({ scene, font, label }: { scene: Scene; font?: string; label: string }) {
  return (
    <View style={styles.world} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Sprite name="sky_day" x={0} y={0} anchored={false} />
      <Sprite name="room_day" x={0} y={0} anchored={false} />
      <Sprite name="terrain" x={0} y={0} anchored={false} />
      {SCENE.decor.map(([name, x, y]) => <Sprite key={`${name}${x}`} name={name} x={x} y={y} />)}
      {[...scene.islands].sort((a, b) => a.y - b.y).map((i) => (
        <View key={i.id} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Sprite name={i.sprite} x={i.x} y={i.y} />
          {i.parasites.map((p) => <Sprite key={p.company} name={p.sprite} x={p.x} y={p.y} />)}
          {i.id === 'this-phone' ? (
            <Text style={[styles.tag, { left: i.x - 40, top: i.y + 3, fontFamily: font }]} numberOfLines={1} maxFontSizeMultiplier={1}>
              {i.label}
            </Text>
          ) : null}
        </View>
      ))}
      <Sprite name="glass_front" x={0} y={0} anchored={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  world: { width: W, height: H, overflow: 'hidden', alignSelf: 'center', backgroundColor: '#2a1e2e' },
  tag: { position: 'absolute', width: 80, textAlign: 'center', fontSize: 10, color: '#fff7e6', textShadowColor: '#2a1e2e', textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 0 },
});
