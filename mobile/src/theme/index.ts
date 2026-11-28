import { createContext, useContext } from 'react';
import { Platform } from 'react-native';

import { PIXEL_FONT, pixelColors } from './pixel';
import { softColors } from './soft';

export type DesignId = 'soft' | 'pixel';

/** The switcher. Any other saved value (old Native, Report, Console) is reset to Soft in prefs. */
export const DESIGNS: { id: DesignId; name: string; hint: string; ready: boolean }[] = [
  { id: 'soft', name: 'Soft', hint: 'Calm cards and a dark summary card', ready: true },
  { id: 'pixel', name: 'Pixel', hint: 'Islands and parasites, pixel art', ready: true },
];

export const isSelectable = (d: string | null): d is DesignId => DESIGNS.some((x) => x.id === d && x.ready);

export const DEFAULT_DESIGN: DesignId = 'soft';

export interface Theme {
  design: DesignId;
  dark: boolean;
  colors: {
    bg: string;
    surface: string;
    text: string;
    muted: string;
    faint: string;
    separator: string;
    accent: string;
    onAccent: string;
    tracker: string;
    track: string;
    demoBg: string;
    demoText: string;
    demoBorder: string;
    danger: string;
    /** Green: blocked / good. */
    good: string;
  };
  fonts: { display?: string; mono: string };
  radius: number;
}

const mono = Platform.select({ ios: 'Menlo', default: 'monospace' });
const softTheme = (dark: boolean): Theme => ({ design: 'soft', dark, colors: softColors(dark), fonts: { mono }, radius: 22 });

const pixelTheme = (dark: boolean, fontReady: boolean): Theme => ({
  design: 'pixel',
  dark,
  colors: pixelColors(dark),
  fonts: { display: fontReady ? PIXEL_FONT : undefined, mono },
  radius: 0,
});

/** `fontReady`: Pixelify Sans has loaded (Pixel falls back to the system font until then). */
export function makeTheme(design: DesignId, dark: boolean, fontReady = false): Theme {
  return design === 'pixel' ? pixelTheme(dark, fontReady) : softTheme(dark);
}

export const ThemeContext = createContext<Theme>(softTheme(false));
export const useTheme = () => useContext(ThemeContext);
