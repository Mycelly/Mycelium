// Soft design tokens. Base colours go through `Theme` (theme/index.ts); the extras below are Soft only.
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
