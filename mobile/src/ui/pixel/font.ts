import { useFonts } from 'expo-font';

/** Pixelify Sans (SIL OFL, licence in assets/pixel). Falls back to the system font until it has loaded. */
export const PIXEL_FONT = 'PixelifySans';

export function usePixelFont(): string | undefined {
  const [loaded] = useFonts({ [PIXEL_FONT]: require('../../../assets/pixel/PixelifySans.ttf') });
  return loaded ? PIXEL_FONT : undefined;
}
