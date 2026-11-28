import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { SCENE, SPRITES } from './atlas';
import { DRAWN_PARASITES, hash, type Island, type Orbit, orbitOf, orbitPoint, type Parasite, type Scene } from './scene';
import { Sprite } from './Sprite';

const [W, H] = SCENE.world;
const MAX_ZOOM = 3;
const RED = '#e8455a';
const INK = '#fff7e6';
const DARK = '#2a1e2e';

export type ParasiteStatus = 'needs' | 'blocked' | 'none';

interface Props {
  scene: Scene;
  font?: string;
  label: string;
  clock: SharedValue<number>;
  still: boolean;
  statusOf: (company: string) => ParasiteStatus;
  onParasite: (company: string) => void;
  /** Visible area in pt. The 320 x 600 world is scaled to cover it (fit), then zooms 1-3x on top. */
  viewW: number;
  viewH: number;
}

const clamp = (v: number, lo: number, hi: number) => {
  'worklet';
  return Math.min(hi, Math.max(lo, v));
};

/** Creatures stand on their slots, parasites wobble, the scene pans and pinch-zooms (snaps to whole zoom steps so pixels stay sharp). */
export function PixelScene({ scene, font, label, clock, still, statusOf, onParasite, viewW, viewH }: Props) {
  const fitK = Math.max(viewW / W, viewH / H);
  const s = useSharedValue(fitK);
  const tx = useSharedValue((viewW - W * fitK) / 2);
  const ty = useSharedValue(viewH - H * fitK); // start at the ground, where This phone stands
  const start = useSharedValue({ s: 1, x: 0, y: 0, fx: 0, fy: 0 });

  const fit = (x: number, y: number, k: number) => {
    'worklet';
    const minX = Math.min(0, viewW - W * k);
    const minY = Math.min(0, viewH - H * k);
    return [W * k < viewW ? (viewW - W * k) / 2 : clamp(x, minX, 0), clamp(y, minY, 0)] as const;
  };
  const zoomTo = (k: number, fx: number, fy: number, animate: boolean) => {
    'worklet';
    const k0 = s.get();
    const [x, y] = fit(fx - ((fx - tx.get()) * k) / k0, fy - ((fy - ty.get()) * k) / k0, k);
    const set = (v: SharedValue<number>, to: number) => v.set(animate ? withTiming(to, { duration: 220 }) : to);
    set(s, k);
    set(tx, x);
    set(ty, y);
  };

  const pan = Gesture.Pan()
    .minDistance(6)
    .onStart(() => {
      start.set({ s: s.get(), x: tx.get(), y: ty.get(), fx: 0, fy: 0 });
    })
    .onUpdate((e) => {
      const [x, y] = fit(start.get().x + e.translationX, start.get().y + e.translationY, s.get());
      tx.set(x);
      ty.set(y);
    });
  const pinch = Gesture.Pinch()
    .onStart((e) => {
      start.set({ s: s.get(), x: tx.get(), y: ty.get(), fx: e.focalX, fy: e.focalY });
    })
    .onUpdate((e) => {
      const st = start.get();
      const k = clamp(st.s * e.scale, fitK, fitK * MAX_ZOOM);
      const [x, y] = fit(st.fx - ((st.fx - st.x) * k) / st.s, st.fy - ((st.fy - st.y) * k) / st.s, k);
      s.set(k);
      tx.set(x);
      ty.set(y);
    })
    .onEnd(() => {
      zoomTo(clamp(Math.round(s.get() / fitK), 1, MAX_ZOOM) * fitK, viewW / 2, viewH / 2, !still);
    });
  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e) => {
      zoomTo((s.get() >= 2 * fitK ? 1 : 2) * fitK, e.x, e.y, !still);
    });
  const gesture = Gesture.Simultaneous(pan, pinch, doubleTap);

  const world = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: s.get() }],
  }));

  const islands = [...scene.islands].sort((a, b) => a.y - b.y);
  return (
    <GestureDetector gesture={gesture}>
      <View style={[styles.view, { width: viewW, height: viewH }]} accessible={false}>
        <Animated.View style={[styles.world, world]} accessibilityLabel={label} accessibilityRole="image">
          <Sprite name="sky_day" x={0} y={0} anchored={false} />
          <Sprite name="room_day" x={0} y={0} anchored={false} />
          <Sprite name="terrain" x={0} y={0} anchored={false} />
          {SCENE.decor.map(([name, x, y]) => (
            <Sprite key={`${name}${x}`} name={name} x={x} y={y} clock={clock} fps={3} phase={(x % 13) / 13} />
          ))}
          {islands.map((i) => (
            <IslandGroup key={i.id} island={i} font={font} clock={clock} statusOf={statusOf} onParasite={onParasite} />
          ))}
          <Sprite name="glass_front" x={0} y={0} anchored={false} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

function IslandGroup({ island: i, font, clock, statusOf, onParasite }: {
  island: Island; font?: string; clock: SharedValue<number>; statusOf: (c: string) => ParasiteStatus; onParasite: (c: string) => void;
}) {
  const phase = (hash(i.id) % 100) / 100;
  // Feet stay on the surface (no bob, like Android); blocked companies leave, at most 3 parasites drawn.
  const drawn = i.parasites.filter((p) => statusOf(p.company) !== 'blocked').slice(0, DRAWN_PARASITES);
  const o = orbitOf(i);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {drawn.map((p, n) => (
        <Tether key={p.company} o={o} n={n} count={drawn.length} clock={clock} needs={statusOf(p.company) === 'needs'} />
      ))}
      <Sprite name={i.sprite} x={i.x} y={i.y} clock={clock} fps={6} phase={phase} />
      {i.id === 'this-phone' ? (
        <Text style={[styles.tag, { left: i.x - 40, top: i.y + 3, fontFamily: font }]} numberOfLines={1} maxFontSizeMultiplier={1}>
          {i.label}
        </Text>
      ) : null}
      {drawn.map((p, n) => (
        <ParasiteSprite key={p.company} p={p} o={o} n={n} count={drawn.length} clock={clock} status={statusOf(p.company)} onPress={() => onParasite(p.company)} />
      ))}
    </View>
  );
}

/** Faint 1 px line from the pet's body to its parasite (red when it needs blocking). Drawn behind the pet. */
function Tether({ o, n, count, clock, needs }: { o: Orbit; n: number; count: number; clock: SharedValue<number>; needs: boolean }) {
  const line = useAnimatedStyle(() => {
    const [x, y] = orbitPoint(o, n, count, clock.get());
    const dx = x - o.cx;
    const dy = y - o.cy;
    return { transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }, { scaleX: Math.max(1, Math.hypot(dx, dy)) }] };
  });
  return <Animated.View pointerEvents="none" style={[styles.tether, { left: o.cx, top: o.cy, backgroundColor: needs ? RED : INK, opacity: needs ? 0.55 : 0.3 }, line]} />;
}

/** A tracker company circling close to its pet; needs-blocking ones carry a red "!". */
function ParasiteSprite({ p, o, n, count, clock, status, onPress }: {
  p: Parasite; o: Orbit; n: number; count: number; clock: SharedValue<number>; status: ParasiteStatus; onPress: () => void;
}) {
  const spec = SPRITES[p.sprite];
  const move = useAnimatedStyle(() => {
    const [x, y] = orbitPoint(o, n, count, clock.get());
    return { transform: [{ translateX: x - Math.round(spec.w / 2) }, { translateY: y - Math.round(spec.h / 2) }] };
  });
  return (
    <Animated.View style={[styles.parasite, { width: spec.w, height: spec.h }, move]} pointerEvents="box-none">
      <Pressable
        onPress={onPress}
        hitSlop={14}
        accessibilityRole="button"
        accessibilityLabel={`${p.company}${status === 'needs' ? ', needs blocking' : ''}`}
        style={StyleSheet.absoluteFill}
      >
        <Sprite name={p.sprite} x={0} y={0} anchored={false} clock={clock} fps={8} phase={n / 3} />
      </Pressable>
      {status === 'needs' ? (
        <View style={styles.mark} pointerEvents="none">
          <Text style={styles.markText} maxFontSizeMultiplier={1}>!</Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  view: { overflow: 'hidden', backgroundColor: DARK },
  world: { position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: '0 0' },
  tag: { position: 'absolute', width: 80, textAlign: 'center', fontSize: 10, color: INK, textShadowColor: DARK, textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 0 },
  parasite: { position: 'absolute', left: 0, top: 0 },
  tether: { position: 'absolute', width: 1, height: 1, transformOrigin: '0 0' },
  mark: { position: 'absolute', left: 5, top: -10, width: 8, height: 9, backgroundColor: RED, borderWidth: 1, borderColor: DARK, alignItems: 'center', justifyContent: 'center' },
  markText: { color: INK, fontSize: 7, lineHeight: 8, fontWeight: '900' },
});
