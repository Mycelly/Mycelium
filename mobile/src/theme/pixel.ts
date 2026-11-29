// Pixel design tokens: warm parchment (light) / night plum (dark), hard 2 pt borders, offset shadows, Pixelify Sans.
import type { Theme } from './index';

export const PIXEL_FONT = 'PixelifySans';

export const pixelColors = (dark: boolean): Omit<Theme['colors'], 'switchOff'> =>
  dark
    ? {
        bg: '#1f1622', surface: '#2f2234', text: '#fff7e6', muted: '#c9b8a6', faint: '#6e5a66',
        separator: '#4a3846', accent: '#8cc4f7', onAccent: '#1f1622', tracker: '#ff8c8c', track: '#3b2a3f',
        demoBg: '#3e2410', demoText: '#f2be5e', demoBorder: '#8a5422', danger: '#ff6b7a', good: '#7fd04a',
      }
    : {
        bg: '#f1e4c3', surface: '#fffaee', text: '#2a1e2e', muted: '#6e5446', faint: '#b8a084',
        separator: '#d9c49a', accent: '#2f68a8', onAccent: '#fffaee', tracker: '#b8203a', track: '#e8d6ac',
        demoBg: '#ffeab4', demoText: '#8a5422', demoBorder: '#c98a3a', danger: '#b8203a', good: '#2f7a2e',
      };

export const pixTokens = (dark: boolean) => ({
  border: dark ? '#d9b98a' : '#2a1e2e',
  shadow: dark ? '#0c080e' : '#a8723f',
  dangerBg: dark ? '#4a1730' : '#ffd8e6',
  goodBg: dark ? '#183e24' : '#d2f07a',
  bw: 2,
  off: 3,
});
