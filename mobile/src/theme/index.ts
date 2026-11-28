import { createContext, useContext } from 'react';
import { Platform } from 'react-native';

import { PIXEL_FONT, pixelColors } from './pixel';
import { softColors } from './soft';

// 'report' (B) and 'console' (C) are old designs: still in the code, hidden from the switcher.
export type DesignId = 'native' | 'soft' | 'pixel' | 'report' | 'console';

/** The switcher. `ready: false` shows "Coming next" and cannot be picked yet. */
export const DESIGNS: { id: DesignId; name: string; hint: string; ready: boolean }[] = [
  { id: 'soft', name: 'Soft', hint: 'Calm cards and a dark summary card', ready: true },
  // Native: hidden from the switcher (code kept). Saved 'native' falls back to Soft.
  { id: 'native', name: 'Native', hint: 'Plain grouped lists, like iOS Settings', ready: false },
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
const serif = Platform.select({ ios: 'Georgia', default: 'serif' });

const native = (dark: boolean): Theme => ({
  design: 'native',
  dark,
  colors: dark
    ? {
        bg: '#000000', surface: '#1c1c1e', text: '#ffffff', muted: '#8e8e93', faint: '#48484a',
        separator: '#38383a', accent: '#0a84ff', onAccent: '#ffffff', tracker: '#0a84ff', track: '#2c2c2e',
        demoBg: '#3a2e10', demoText: '#ffd60a', demoBorder: '#3a2e10', danger: '#ff453a', good: '#30d158',
      }
    : {
        bg: '#f2f2f7', surface: '#ffffff', text: '#000000', muted: '#6b6b70', faint: '#c7c7cc',
        separator: '#e5e5ea', accent: '#007aff', onAccent: '#ffffff', tracker: '#007aff', track: '#e5e5ea',
        demoBg: '#fff4d6', demoText: '#8a5a00', demoBorder: '#fff4d6', danger: '#ff3b30', good: '#248a3d',
      },
  fonts: { mono },
  radius: 12,
});

const report = (dark: boolean): Theme => ({
  design: 'report',
  dark,
  colors: dark
    ? {
        bg: '#1a1816', surface: '#221f1c', text: '#ece6dc', muted: '#a39a8c', faint: '#5a5248',
        separator: '#3a352e', accent: '#e0705c', onAccent: '#1a1816', tracker: '#e0705c', track: '#2f2a24',
        demoBg: 'transparent', demoText: '#e0705c', demoBorder: '#6b3a30', danger: '#e0705c', good: '#7fb08a',
      }
    : {
        bg: '#f7f4ee', surface: '#fbf9f5', text: '#222222', muted: '#6d665c', faint: '#b8afa1',
        separator: '#d8d1c4', accent: '#a8402f', onAccent: '#ffffff', tracker: '#a8402f', track: '#e7e1d6',
        demoBg: 'transparent', demoText: '#9a3b2e', demoBorder: '#d9b3ab', danger: '#a8402f', good: '#3d7a4a',
      },
  fonts: { display: serif, mono },
  radius: 2,
});

const consoleTheme = (): Theme => ({
  design: 'console',
  dark: true,
  colors: {
    bg: '#0e1116', surface: '#161b22', text: '#d7dde5', muted: '#8b949e', faint: '#6e7681',
    separator: '#262c36', accent: '#3fd0b5', onAccent: '#0e1116', tracker: '#3fd0b5', track: '#1d232c',
    demoBg: 'transparent', demoText: '#e3b341', demoBorder: '#5c4a1a', danger: '#f0883e', good: '#3fb950',
  },
  fonts: { mono },
  radius: 8,
});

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
  if (design === 'soft') return softTheme(dark);
  if (design === 'pixel') return pixelTheme(dark, fontReady);
  if (design === 'report') return report(dark);
  if (design === 'console') return consoleTheme();
  return native(dark);
}

export const ThemeContext = createContext<Theme>(native(false));
export const useTheme = () => useContext(ThemeContext);

/** Colors for the category segments in B and C. */
export const categoryColors: Record<string, string> = {
  analytics: '#3fd0b5',
  social: '#58a6ff',
  ads: '#f0883e',
  fingerprinting: '#d2a8ff',
};

const dotPalette = ['#4285f4', '#5e5ce6', '#30b0c7', '#ff9f0a', '#34c759', '#ff375f', '#7856ff', '#8e8e93'];
export function dotColor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return dotPalette[h % dotPalette.length];
}
