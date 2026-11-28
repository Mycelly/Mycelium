import { type ReactNode, useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { usePix } from './kit';

export type SheetStop = 0 | 1 | 2; // peek, half, full
const FLING = 1200;

/** Picks the stop to settle on: a fast fling moves one stop, otherwise the nearest. Same rule as GardenSheet.kt. */
export function settleStop(stops: readonly number[], h: number, velocityY: number): SheetStop {
  'worklet';
  let i = 0;
  for (let n = 1; n < stops.length; n++) if (Math.abs(stops[n] - h) < Math.abs(stops[i] - h)) i = n;
  if (velocityY < -FLING) i = Math.min(i + 1, 2);
  else if (velocityY > FLING) i = Math.max(i - 1, 0);
  return i as SheetStop;
}

interface Props {
  /** Heights in pt for peek, half, full. */
  stops: [number, number, number];
  stop: SheetStop;
  onStop: (s: SheetStop) => void;
  header: ReactNode;
  menu: ReactNode;
  children: ReactNode;
  bottomInset: number;
}

/** Pixel sheet over the terrarium: drag the header between 3 stops, tap it to toggle peek/half. Scene above stays live. */
export function PixSheet({ stops, stop, onStop, header, menu, children, bottomInset }: Props) {
  const { c, k } = usePix();
  const h = useSharedValue(stops[stop]);
  const start = useSharedValue(0);
  const full = stops[2];

  useEffect(() => {
    h.set(withTiming(stops[stop], { duration: 240 }));
  }, [stop, stops, h]);

  const toggle = () => onStop(stop === 0 ? 1 : 0);
  const drag = Gesture.Pan()
    .activeOffsetY([-6, 6])
    .onStart(() => {
      start.set(h.get());
    })
    .onUpdate((e) => {
      h.set(Math.min(stops[2], Math.max(stops[0], start.get() - e.translationY)));
    })
    .onEnd((e) => {
      const to = settleStop(stops, h.get(), e.velocityY);
      h.set(withTiming(stops[to], { duration: 240 }));
      scheduleOnRN(onStop, to);
    });
  const tap = Gesture.Tap().onEnd(() => {
    scheduleOnRN(toggle);
  });

  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: full - h.get() }] }));

  return (
    <Animated.View style={[styles.sheet, { height: full, backgroundColor: c.surface, borderColor: k.border, borderTopWidth: k.bw }, slide]}>
      <GestureDetector gesture={Gesture.Exclusive(drag, tap)}>
        <View
          style={styles.header}
          accessible
          accessibilityRole="button"
          accessibilityHint={stop === 0 ? 'Opens the menu' : 'Closes the menu'}
          onAccessibilityTap={toggle}
        >
          <View style={[styles.handle, { backgroundColor: k.border }]} />
          {header}
        </View>
      </GestureDetector>
      <View style={styles.menuRow}>{menu}</View>
      <SheetBody h={h} full={full} hidden={stop === 0} bottomInset={bottomInset}>{children}</SheetBody>
    </Animated.View>
  );
}

function SheetBody({ h, full, hidden, bottomInset, children }: { h: SharedValue<number>; full: number; hidden: boolean; bottomInset: number; children: ReactNode }) {
  // Keep the end of the list reachable at half height: pad by what is still below the screen edge.
  const pad = useAnimatedStyle(() => ({ height: full - h.get() + bottomInset + 16 }));
  return (
    <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}>
      {children}
      <Animated.View style={pad} />
    </ScrollView>
  );
}

/** One short stat box in the peek row. */
export function MiniStat({ label }: { label: string }) {
  const { c, k, text } = usePix();
  return (
    <View style={[styles.mini, { borderColor: k.border, borderWidth: k.bw, backgroundColor: c.bg }]} accessible accessibilityLabel={label}>
      <Text style={text(12)} numberOfLines={1} maxFontSizeMultiplier={1.3}>{label}</Text>
    </View>
  );
}

/** Menu button in the peek row; the chosen sheet section is inverted. */
export function MenuButton({ label, onPress, selected }: { label: string; onPress: () => void; selected?: boolean }) {
  const { c, k, text } = usePix();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected ? { selected } : undefined}
      style={({ pressed }) => [styles.menu, { borderColor: k.border, borderWidth: k.bw, backgroundColor: selected ? k.border : pressed ? c.track : c.surface }]}
    >
      <Text style={text(13, selected ? c.surface : c.text)} numberOfLines={1} maxFontSizeMultiplier={1.3}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  header: { paddingTop: 8, paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  handle: { width: 40, height: 4, alignSelf: 'center' },
  menuRow: { flexDirection: 'row', gap: 6, paddingHorizontal: 16 },
  body: { flex: 1 },
  bodyContent: { padding: 16, gap: 16 },
  mini: { flex: 1, minHeight: 32, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  menu: { flex: 1, minHeight: 44, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
});
