// Soft design tokens. Base colours go through `Theme` (theme/index.ts); the extras below are Soft only.
import type { TextStyle } from 'react-native';

import type { Theme } from './index';

// Warm, quiet palette. Colour only where it means something: refused (green), got through (red), tracker categories.
// "accent" is ink: primary buttons and selected tabs are inverted ink on bone, never tinted.
const P = {
  dark: {
    bg: '#121310', surface: '#1B1C18', hairline: '#30332A', text: '#EDEAE0', secondary: '#A8A698', faint: '#6F6E64',
    track: '#24251F', refused: '#93B57C', through: '#E0735A', analytics: '#D4A748', social: '#7FA6BC', ads: '#B9809F', other: '#4C4D44',
  },
  light: {
    bg: '#F4F1E8', surface: '#FFFDF7', hairline: '#DCD7C8', text: '#1C1D18', secondary: '#5F5F55', faint: '#9C998C',
    track: '#ECE8DC', refused: '#46683A', through: '#A8432F', analytics: '#80600F', social: '#3F6478', ads: '#86476A', other: '#CFC9B8',
  },
};
export const palette = (dark: boolean) => (dark ? P.dark : P.light);

export const softColors = (dark: boolean): Theme['colors'] => {
  const p = palette(dark);
  return {
    bg: p.bg, surface: p.surface, text: p.text, muted: p.secondary, faint: p.faint, separator: p.hairline,
    accent: p.text, onAccent: p.bg, tracker: p.through, track: p.track,
    demoBg: p.track, demoText: p.text, demoBorder: p.hairline, danger: p.through, good: p.refused,
  };
};

export interface SoftTokens {
  hero: string;
  heroText: string;
  heroMuted: string;
  heroLine: string;
  /** The hero card: white with dark text and accent bars in light mode, dark only in dark mode. */
  heroCard: { bg: string; text: string; muted: string; bar: string; barHi: string };
  dangerBg: string;
  goodBg: string;
  neutralBg: string;
  /** iOS shadow (light mode only; dark mode uses a hairline border instead). */
  shadow: { shadowColor: string; shadowOpacity: number; shadowRadius: number; shadowOffset: { width: number; height: number } } | null;
  border: string | null;
  radius: { card: number; tile: number; pill: number };
  space: { xs: number; s: number; m: number; l: number; xl: number };
}

export const softTokens = (dark: boolean): SoftTokens => {
  const p = palette(dark);
  return {
    hero: dark ? '#24251F' : p.text,
    heroText: dark ? p.text : p.bg,
    heroMuted: p.secondary,
    heroLine: p.hairline,
    heroCard: { bg: p.surface, text: p.text, muted: p.secondary, bar: p.other, barHi: p.text },
    dangerBg: dark ? 'rgba(224,115,90,0.14)' : 'rgba(168,67,47,0.09)',
    goodBg: dark ? 'rgba(147,181,124,0.14)' : 'rgba(70,104,58,0.09)',
    neutralBg: p.track,
    shadow: dark ? null : { shadowColor: '#3A3426', shadowOpacity: 0.05, shadowRadius: 16, shadowOffset: { width: 0, height: 4 } },
    border: dark ? p.hairline : null,
    radius: { card: 12, tile: 12, pill: 999 },
    space: { xs: 4, s: 8, m: 16, l: 24, xl: 32 },
  };
};

/** Type scale shared by every view. Sizes follow iOS text styles; numbers use tabular figures. */
export const TYPE = {
  hero: { fontSize: 72, lineHeight: 78, fontWeight: '700', letterSpacing: -2.5, fontVariant: ['tabular-nums'] },
  display: { fontSize: 48, lineHeight: 54, fontWeight: '700', letterSpacing: -1.5, fontVariant: ['tabular-nums'] },
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: -0.6 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.3 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 22 },
  callout: { fontSize: 15, lineHeight: 20 },
  footnote: { fontSize: 13, lineHeight: 18 },
  caption: { fontSize: 11, lineHeight: 13, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase' },
  mono: { fontSize: 13, lineHeight: 18 },
} satisfies Record<string, TextStyle>;

/** Spacing steps (pt). */
export const SPACE = { xs: 4, s: 8, m: 16, l: 24, xl: 32 } as const;

/** Category colours for charts and tags. Fingerprinting has no colour of its own: secondary ink. */
export const categoryColor = (category: string, dark: boolean): string => {
  const p = palette(dark);
  return ({ ads: p.ads, analytics: p.analytics, social: p.social } as Record<string, string>)[category] ?? p.secondary;
};

/** Lookups that are not trackers ("other" in charts). */
export const otherColor = (dark: boolean) => palette(dark).other;
