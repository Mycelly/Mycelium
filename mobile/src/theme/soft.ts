// Soft design tokens. Base colours go through `Theme` (theme/index.ts); the extras below are Soft only.
import type { TextStyle } from 'react-native';

import type { Theme } from './index';

export const softColors = (dark: boolean): Theme['colors'] =>
  dark
    ? {
        bg: '#0b0b0d', surface: '#18181b', text: '#f2f2f4', muted: '#9b9ba1', faint: '#4b4b51',
        separator: '#26262a', accent: '#8b8afc', onAccent: '#0b0b0d', tracker: '#ff6b6f', track: '#232327',
        demoBg: '#2b2410', demoText: '#f3c969', demoBorder: '#2b2410', danger: '#ff6b6f', good: '#3dd68c',
      }
    : {
        bg: '#f4f3ef', surface: '#ffffff', text: '#17171a', muted: '#6c6c72', faint: '#b8b8bd',
        separator: '#ecebe6', accent: '#5b5bd6', onAccent: '#ffffff', tracker: '#e5484d', track: '#efeee9',
        demoBg: '#fbf1d9', demoText: '#8a5a00', demoBorder: '#fbf1d9', danger: '#e5484d', good: '#2f9e5b',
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

export const softTokens = (dark: boolean): SoftTokens => ({
  hero: dark ? '#1f1f24' : '#17171a',
  heroText: '#f5f5f7',
  heroMuted: '#9a9aa2',
  heroLine: dark ? '#3a3a42' : '#3b3b42',
  heroCard: dark
    ? { bg: '#1f1f24', text: '#f5f5f7', muted: '#9a9aa2', bar: '#3a3a42', barHi: '#8b8afc' }
    : { bg: '#ffffff', text: '#17171a', muted: '#6c6c72', bar: 'rgba(91,91,214,0.32)', barHi: '#5b5bd6' },
  dangerBg: dark ? 'rgba(255,107,111,0.16)' : 'rgba(229,72,77,0.10)',
  goodBg: dark ? 'rgba(61,214,140,0.16)' : 'rgba(47,158,91,0.10)',
  neutralBg: dark ? '#26262b' : '#efeee9',
  shadow: dark ? null : { shadowColor: '#2b2a26', shadowOpacity: 0.07, shadowRadius: 24, shadowOffset: { width: 0, height: 8 } },
  border: dark ? '#26262a' : null,
  radius: { card: 12, tile: 12, pill: 999 },
  space: { xs: 4, s: 8, m: 16, l: 24, xl: 32 },
});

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

/** Category colours for charts and tags: indigo family plus one warm and one cool, readable in light and dark. */
export const categoryColor = (category: string, dark: boolean): string =>
  ({
    ads: dark ? '#ff8a65' : '#d9572b',
    analytics: dark ? '#8b8afc' : '#5b5bd6',
    social: dark ? '#4cc9f0' : '#1f8fb8',
    fingerprinting: dark ? '#f7b955' : '#b7791f',
  })[category] ?? (dark ? '#9b9ba1' : '#6c6c72');
