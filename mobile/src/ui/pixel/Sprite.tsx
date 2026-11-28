import { Image, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';

import { SPRITES, type SpriteName } from './atlas';
import { frameAt } from './motion';
import { SOURCES } from './sources';

interface Props {
  name: SpriteName;
  /** Art pixels. With `anchored` (default) this is the sprite's anchor point, else its top-left corner. */
  x: number;
  y: number;
  anchored?: boolean;
  /** Plays the strip on the UI thread when given. */
  clock?: SharedValue<number>;
  fps?: number;
  phase?: number;
}

/**
 * A sprite strip, 1 art pixel = 1 pt. The PNGs ship at @2x/@3x (nearest-neighbour), so on iPhones each art pixel maps
 * to whole device pixels and stays crisp. Positions are whole points for the same reason.
 */
export function Sprite({ name, x, y, anchored = true, clock, fps = 6, phase = 0 }: Props) {
  const s = SPRITES[name];
  const left = Math.round(anchored ? x - s.anchor[0] : x);
  const top = Math.round(anchored ? y - s.anchor[1] : y);
  const frames: number = s.frames;
  const strip = useAnimatedStyle(() => ({
    transform: [{ translateX: clock && frames > 1 ? -frameAt(clock.get(), fps, frames, phase) * s.w : 0 }],
  }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left, top, width: s.w, height: s.h, overflow: 'hidden' }}>
      <Animated.View style={[{ width: s.w * frames, height: s.h }, strip]}>
        <Image source={SOURCES[name]} style={{ width: s.w * frames, height: s.h }} resizeMode="stretch" fadeDuration={0} />
      </Animated.View>
    </View>
  );
}
