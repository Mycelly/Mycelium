// Colour themes for Soft. Each one: bg, surface, line, text, secondary, accent, got-through and the categories.
// No green: refused is normal and stays neutral; colour marks what got through, actions and categories.

export interface Palette {
  bg: string;
  surface: string;
  line: string;
  text: string;
  secondary: string;
  accent: string;
  through: string;
  analytics: string;
  social: string;
  ads: string;
  fingerprinting: string;
  other: string;
}

export type ThemeId = 'graphite' | 'paper' | 'midnight' | 'terminal';
export type ThemeChoice = 'system' | ThemeId;

const KEYS: (keyof Palette)[] = ['bg', 'surface', 'line', 'text', 'secondary', 'accent', 'through', 'analytics', 'social', 'ads', 'fingerprinting', 'other'];
const make = (hex: string): Palette => {
  const v = hex.trim().split(/\s+/);
  return Object.fromEntries(KEYS.map((k, i) => [k, v[i]])) as unknown as Palette;
};

export const PALETTES: Record<ThemeId, { name: string; dark: boolean; p: Palette }> = {
  graphite: { name: 'Graphite', dark: true, p: make('#0F1012 #181A1D #2A2D32 #F3F4F5 #9BA1A9 #2F6FD6 #FF7452 #6EA8FE #4FC1B0 #E5C07B #D98CA6 #6B7280') },
  paper: { name: 'Paper', dark: false, p: make('#FAFAF7 #FFFFFF #E4E4DE #16171A #5C6066 #1F4FD8 #B83C0A #2563A8 #0F766E #8A6A00 #A0325A #8C8E86') },
  midnight: { name: 'Midnight', dark: true, p: make('#0B1220 #121B2D #223049 #E6EDF7 #93A4BF #2B74B8 #FF8A5B #63B3ED #4FD1C5 #ECC94B #F687B3 #6A7C9C') },
  terminal: { name: 'Terminal', dark: true, p: make('#000000 #0C0C0C #262626 #E8E3D3 #9A9584 #A96D14 #FF5C48 #F2B134 #5BC0BE #D9D9D9 #E07A9B #6A6A6A') },
};

export const THEME_CHOICES: { id: ThemeChoice; name: string }[] = [
  { id: 'system', name: 'Match system' },
  { id: 'graphite', name: 'Graphite' },
  { id: 'paper', name: 'Paper' },
  { id: 'midnight', name: 'Midnight' },
  { id: 'terminal', name: 'Terminal' },
];
export const isThemeChoice = (v: string | null): v is ThemeChoice => THEME_CHOICES.some((x) => x.id === v);

/** "Match system": Graphite when the phone is dark, Paper when light. */
export const resolveTheme = (choice: ThemeChoice, systemDark: boolean): ThemeId => (choice === 'system' ? (systemDark ? 'graphite' : 'paper') : choice);

export type FontId = 'plex' | 'editorial' | 'system';
export const FONT_CHOICES: { id: FontId; name: string; hint: string }[] = [
  { id: 'plex', name: 'Plex', hint: 'IBM Plex Sans, Plex Mono for domains' },
  { id: 'editorial', name: 'Editorial', hint: 'Newsreader titles, system text' },
  { id: 'system', name: 'System', hint: 'San Francisco' },
];
export const isFont = (v: string | null): v is FontId => v === 'plex' || v === 'editorial' || v === 'system';

export type Density = 'comfortable' | 'compact';
export const isDensity = (v: string | null): v is Density => v === 'comfortable' || v === 'compact';
export type Corners = 'soft' | 'sharp';
export const isCorners = (v: string | null): v is Corners => v === 'soft' || v === 'sharp';

/** Mix two #RRGGBB colours: w = share of `b` (0..1). */
export function mix(a: string, b: string, w: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v * (1 - w) + y[i] * w).toString(16).padStart(2, '0')).join('')}`;
}

/** #RRGGBB + alpha (0..1) as #RRGGBBAA. */
export const alpha = (hex: string, a: number) => `${hex.slice(0, 7)}${Math.round(a * 255).toString(16).padStart(2, '0')}`;
