// Text and TextInput that follow Settings > Appearance > Font. Plex: IBM Plex Sans by weight, Plex Mono only where a
// style asks for `t.fonts.mono` (domains). Editorial: Newsreader for titles and big numbers (20 pt+, semibold+),
// system font for the rest. System: untouched. Pixel keeps its own font.
import { createContext, useContext } from 'react';
import { Text as RNText, TextInput as RNTextInput, StyleSheet, type TextInputProps, type TextProps, type TextStyle } from 'react-native';

import { PLEX_MONO, type Theme, useTheme } from './index';

const SANS: Record<number, string> = { 400: 'IBMPlexSans_400Regular', 500: 'IBMPlexSans_500Medium', 600: 'IBMPlexSans_600SemiBold', 700: 'IBMPlexSans_700Bold' };
const MONO: Record<number, string> = { 400: 'IBMPlexMono_400Regular', 500: 'IBMPlexMono_500Medium', 600: 'IBMPlexMono_600SemiBold', 700: 'IBMPlexMono_600SemiBold' };
const SERIF = 'Newsreader_600SemiBold';

const weightOf = (w: TextStyle['fontWeight']): number => {
  const n = w === 'bold' ? 700 : w === 'normal' || w === undefined ? 400 : Number(w);
  return n >= 700 ? 700 : n >= 600 ? 600 : n >= 500 ? 500 : 400;
};

/** Font family + weight reset for a flattened style, or null to leave it as it is. */
export function fontFor(t: Theme, s: TextStyle, nested: boolean): TextStyle | null {
  if (t.design !== 'soft' || !t.fonts.ready) return null;
  const w = weightOf(s.fontWeight);
  if (s.fontFamily === PLEX_MONO) return { fontFamily: MONO[w], fontWeight: 'normal' };
  if (s.fontFamily) return null;
  // Nested spans without their own weight or size inherit the parent's family.
  if (nested && s.fontWeight === undefined && s.fontSize === undefined) return null;
  const big = (s.fontSize ?? 17) >= 20 && w >= 600;
  if (t.fonts.kind === 'editorial') return big ? { fontFamily: SERIF, fontWeight: 'normal', letterSpacing: 0 } : null;
  if (t.fonts.kind === 'plex') return { fontFamily: SANS[w], fontWeight: 'normal' };
  return null;
}

/** Native header title font (pushed screens). */
export function headerFont(t: Theme, large = false): string | undefined {
  if (t.design === 'pixel') return t.fonts.display;
  if (!t.fonts.ready) return undefined;
  if (t.fonts.kind === 'plex') return SANS[large ? 700 : 600];
  if (t.fonts.kind === 'editorial') return SERIF;
  return undefined;
}

const Nested = createContext(false);

export function Text(props: TextProps) {
  const t = useTheme();
  const nested = useContext(Nested);
  const f = fontFor(t, StyleSheet.flatten(props.style) ?? {}, nested);
  const el = <RNText {...props} style={f ? [props.style, f] : props.style} />;
  return nested ? el : <Nested.Provider value>{el}</Nested.Provider>;
}

export function TextInput(props: TextInputProps) {
  const t = useTheme();
  const f = fontFor(t, StyleSheet.flatten(props.style) ?? {}, false);
  return <RNTextInput {...props} style={f ? [props.style, f] : props.style} />;
}
