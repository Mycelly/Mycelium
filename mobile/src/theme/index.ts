import { createContext, useContext } from 'react';
import { Platform } from 'react-native';

import { PIXEL_FONT, pixelColors } from './pixel';
import { softColors } from './soft';

export type DesignId = 'soft' | 'pixel';

/** Skins. Pixel is kept in the code but hidden (ready: false), so a saved Pixel choice falls back to Soft. */
export const DESIGNS: { id: DesignId; name: string; hint: string; ready: boolean }[] = [
  { id: 'soft', name: 'Soft', hint: 'Calm cards and a dark summary card', ready: true },
  { id: 'pixel', name: 'Pixel', hint: 'Islands and parasites, pixel art', ready: false },
];

/** How much the app shows. Same data and logic behind all three; only the layout changes. */
export type ViewId = 'simple' | 'detailed' | 'pro';
export const VIEWS: { id: ViewId; name: string; hint: string }[] = [
  { id: 'simple', name: 'Simple', hint: 'One big number, plain words, one clear action.' },
  { id: 'detailed', name: 'Detailed', hint: 'Charts, company breakdown, filters and live activity.' },
  { id: 'pro', name: 'Pro', hint: 'Dense tables, search, sort, block list and export.' },
];
export const isView = (v: string | null): v is ViewId => v === 'simple' || v === 'detailed' || v === 'pro';
export const DEFAULT_VIEW: ViewId = 'simple';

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
