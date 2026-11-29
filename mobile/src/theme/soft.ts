// Soft design tokens, derived from the theme (palette, density, corners).
import type { TextStyle } from 'react-native';

import type { Theme } from './index';
import { alpha } from './palettes';

export interface SoftTokens {
  hero: string;
  heroText: string;
  heroMuted: string;
  heroLine: string;
  /** The hero card: surface colour, with category-neutral bars and the accent for the highlighted bar. */
  heroCard: { bg: string; text: string; muted: string; bar: string; barHi: string };
  dangerBg: string;
  goodBg: string;
  neutralBg: string;
  accentBg: string;
  /** iOS shadow (light themes only; dark themes use a hairline border instead). */
  shadow: { shadowColor: string; shadowOpacity: number; shadowRadius: number; shadowOffset: { width: number; height: number } } | null;
  border: string | null;
  radius: { card: number; tile: number; pill: number; control: number };
  space: { xs: number; s: number; m: number; l: number; xl: number };
  /** Density: card padding, gap between blocks, row height. */
  pad: number;
  gap: number;
  row: number;
}

export const softTokens = (t: Theme): SoftTokens => {
  const p = t.palette;
  const c = t.colors;
  const sharp = t.corners === 'sharp';
  const compact = t.density === 'compact';
  return {
    hero: c.surface,
    heroText: c.text,
    heroMuted: c.muted,
    heroLine: c.separator,
    heroCard: { bg: c.surface, text: c.text, muted: c.muted, bar: p.other, barHi: c.accent },
    dangerBg: alpha(p.through, t.dark ? 0.16 : 0.1),
    goodBg: c.track,
    neutralBg: c.track,
    accentBg: alpha(p.accent, t.dark ? 0.2 : 0.1),
    shadow: t.dark ? null : { shadowColor: '#1A1C20', shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 3 } },
    border: t.dark ? c.separator : null,
    radius: sharp ? { card: 4, tile: 4, pill: 4, control: 4 } : { card: 14, tile: 12, pill: 999, control: 10 },
    space: { xs: 4, s: 8, m: 16, l: 24, xl: 32 },
    pad: compact ? 12 : 16,
    gap: compact ? 10 : 16,
    row: compact ? 44 : 56,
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

/** Category colours for charts and tags. */
export const categoryColor = (category: string, t: Theme): string => {
  const p = t.palette;
  return ({ ads: p.ads, analytics: p.analytics, social: p.social, fingerprinting: p.fingerprinting } as Record<string, string>)[category] ?? p.other;
};

/** Lookups that are not trackers ("other" in charts). */
export const otherColor = (t: Theme) => t.palette.other;
