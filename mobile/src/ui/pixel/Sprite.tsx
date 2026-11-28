import { Image, View } from 'react-native';

import { SPRITES, type SpriteName } from './atlas';
import { SOURCES } from './sources';

interface Props {
  name: SpriteName;
  /** Art pixels. With `anchored` (default) this is the sprite's anchor point, else its top-left corner. */
  x: number;
  y: number;
  frame?: number;
  anchored?: boolean;
}

/**
 * One frame of a sprite strip, 1 art pixel = 1 pt. The PNGs ship at @2x/@3x (nearest-neighbour), so on iPhones each
 * art pixel maps to whole device pixels and stays crisp. Positions are rounded to whole points for the same reason.
 */
export function Sprite({ name, x, y, frame = 0, anchored = true }: Props) {
  const s = SPRITES[name];
  const left = Math.round(anchored ? x - s.anchor[0] : x);
  const top = Math.round(anchored ? y - s.anchor[1] : y);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left, top, width: s.w, height: s.h, overflow: 'hidden' }}>
      <Image source={SOURCES[name]} style={{ position: 'absolute', left: -(frame % s.frames) * s.w, top: 0, width: s.w * s.frames, height: s.h }} resizeMode="stretch" fadeDuration={0} />
    </View>
  );
}
