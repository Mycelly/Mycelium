import { createContext, useContext } from 'react';
import { Platform } from 'react-native';

import { type Corners, type Density, type FontId, mix, type Palette, PALETTES, resolveTheme, type ThemeChoice, type ThemeId } from './palettes';
import { PIXEL_FONT, pixelColors } from './pixel';

export type DesignId = 'soft' | 'pixel';

/** Skins. Pixel is kept in the code but hidden (ready: false), so a saved Pixel choice falls back to Soft. */
export const DESIGNS: { id: DesignId; name: string; hint: string; ready: boolean }[] = [
  { id: 'soft', name: 'Soft', hint: 'Calm cards and a dark summary card', ready: true },
  { id: 'pixel', name: 'Pixel', hint: 'Islands and parasites, pixel art', ready: false },
];

/** How much the app shows. Same data and logic behind all three; only the layout changes. */
export type ViewId = 'simple' | 'detailed' | 'pro';
export const VIEWS: { id: ViewId; name: string; hint: string }[] = [
  { id: 'simple', name: 'Simple', hint: 'One number, plain words' },
  { id: 'detailed', name: 'Detailed', hint: 'Charts and companies' },
  { id: 'pro', name: 'Pro', hint: 'Tables, search, export' },
];
export const isView = (v: string | null): v is ViewId => v === 'simple' || v === 'detailed' || v === 'pro';
export const DEFAULT_VIEW: ViewId = 'simple';

export const isSelectable = (d: string | null): d is DesignId => DESIGNS.some((x) => x.id === d && x.ready);

export const DEFAULT_DESIGN: DesignId = 'soft';

export interface Theme {
  design: DesignId;
  dark: boolean;
  themeId: ThemeId;
  palette: Palette;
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
    /** Got through / errors. */
    danger: string;
    /** Refused / blocked: neutral, never green. */
    good: string;
    /** Switch track when off: a visible neutral. */
    switchOff: string;
  };
  /** `mono` is for domains only. `kind` picks the text family (see theme/Text.tsx). */
  fonts: { display?: string; mono: string; kind: FontId; ready: boolean };
  density: Density;
  corners: Corners;
  radius: number;
}

const SYS_MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });
export const PLEX_MONO = 'IBMPlexMono_400Regular';

export interface ThemeInput {
  design: DesignId;
  choice: ThemeChoice;
  systemDark: boolean;
  font: FontId;
  density: Density;
  corners: Corners;
  /** Plex / Newsreader files loaded (system font until then). */
  fontsReady: boolean;
  pixelFontReady: boolean;
}

export const softColors = (p: Palette): Theme['colors'] => ({
  bg: p.bg,
  surface: p.surface,
  text: p.text,
  muted: p.secondary,
  faint: mix(p.secondary, p.bg, 0.35),
  separator: p.line,
  accent: p.accent,
  onAccent: '#FFFFFF',
  tracker: p.through,
  track: mix(p.line, p.bg, 0.45),
  demoBg: mix(p.line, p.bg, 0.45),
  demoText: p.text,
  demoBorder: p.line,
  danger: p.through,
  good: p.secondary,
  switchOff: mix(p.secondary, p.surface, 0.45),
});

export function makeTheme(i: ThemeInput): Theme {
  const themeId = resolveTheme(i.choice, i.systemDark);
  const { dark, p } = PALETTES[themeId];
  if (i.design === 'pixel') {
    const pc = pixelColors(i.systemDark);
    return {
      design: 'pixel', dark: i.systemDark, themeId, palette: p, colors: { ...pc, switchOff: pc.faint },
      fonts: { display: i.pixelFontReady ? PIXEL_FONT : undefined, mono: SYS_MONO, kind: 'system', ready: true },
      density: 'comfortable', corners: 'sharp', radius: 0,
    };
  }
  const plexMono = i.fontsReady && i.font !== 'system';
  return {
    design: 'soft', dark, themeId, palette: p, colors: softColors(p),
    fonts: { mono: plexMono ? PLEX_MONO : SYS_MONO, kind: i.fontsReady ? i.font : 'system', ready: i.fontsReady },
    density: i.density, corners: i.corners, radius: i.corners === 'sharp' ? 4 : 14,
  };
}

const DEFAULT_INPUT: ThemeInput = { design: 'soft', choice: 'system', systemDark: false, font: 'system', density: 'comfortable', corners: 'soft', fontsReady: false, pixelFontReady: false };
export const ThemeContext = createContext<Theme>(makeTheme(DEFAULT_INPUT));
export const useTheme = () => useContext(ThemeContext);
