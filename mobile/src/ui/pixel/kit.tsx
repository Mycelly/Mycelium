// Pixel UI kit: hard 2 pt borders, offset block shadows, Pixelify Sans. Same roles as the Soft parts.
import { type SFSymbol, SymbolView } from 'expo-symbols';
import type { ReactElement, ReactNode } from 'react';
import { Pressable, type RefreshControlProps, ScrollView, type StyleProp, StyleSheet, Text, type TextStyle, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../theme';
import { pixTokens } from '../../theme/pixel';

export type PixTone = 'danger' | 'good' | 'neutral';

export function usePix() {
  const t = useTheme();
  const k = pixTokens(t.dark);
  const font = t.fonts.display;
  /** Text style in the pixel font. Line height grows with the size so Dynamic Type never clips. */
  const text = (size: number, color: string = t.colors.text): TextStyle => ({ fontFamily: font, fontSize: size, lineHeight: Math.round(size * 1.35), color });
  return { t, c: t.colors, k, font, text };
}

const useLarge = () => useWindowDimensions().fontScale >= 1.5;

/** Tab screen: pixel title at the top safe area, 16 pt sides. The pixel tab bar is docked, so no extra bottom space. */
export function PixScreen({ title, subtitle, children, refreshControl }: { title: string; subtitle?: ReactNode; children: ReactNode; refreshControl?: ReactElement<RefreshControlProps> }) {
  const { c } = usePix();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 8 }]}
      refreshControl={refreshControl}
      contentInsetAdjustmentBehavior="never"
    >
      <PixTitle title={title} />
      {subtitle ? <View style={styles.subtitle}>{subtitle}</View> : null}
      {children}
    </ScrollView>
  );
}

export function PixTitle({ title }: { title: string }) {
  const { text } = usePix();
  return <Text style={[text(32), styles.title]} accessibilityRole="header" maxFontSizeMultiplier={1.4}>{title}</Text>;
}

/** Box with a 2 pt border and a hard shadow offset down-right. */
export function PixPanel({ children, style, tone }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'dark' }) {
  const { c, k } = usePix();
  return (
    <View style={{ paddingRight: k.off, paddingBottom: k.off }}>
      <View style={[StyleSheet.absoluteFill, { left: k.off, top: k.off, backgroundColor: k.shadow }]} />
      <View style={[styles.panel, { borderWidth: k.bw, borderColor: k.border, backgroundColor: tone === 'dark' ? k.border : c.surface }, style]}>{children}</View>
    </View>
  );
}

export function PixSection({ title }: { title: string }) {
  const { c, text } = usePix();
  return <Text style={[text(18), styles.section]} accessibilityRole="header">{`${title}`.toUpperCase()}<Text style={{ color: c.faint }}> ▪</Text></Text>;
}

/** Block button. Pressing moves it into its shadow. */
export function PixButton({ label, onPress, primary, danger, a11y, disabled }: { label: string; onPress: () => void; primary?: boolean; danger?: boolean; a11y?: string; disabled?: boolean }) {
  const { c, k, text } = usePix();
  const bg = danger ? c.danger : primary ? k.border : c.surface;
  const fg = danger || primary ? c.bg : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={{ paddingRight: k.off, paddingBottom: k.off, opacity: disabled ? 0.5 : 1 }}
    >
      {({ pressed }) => (
        <>
          <View style={[StyleSheet.absoluteFill, { left: k.off, top: k.off, backgroundColor: k.shadow }]} />
          <View style={[styles.btn, { borderWidth: k.bw, borderColor: k.border, backgroundColor: bg, transform: [{ translateX: pressed ? k.off : 0 }, { translateY: pressed ? k.off : 0 }] }]}>
            <Text style={text(16, fg)}>{label}</Text>
          </View>
        </>
      )}
    </Pressable>
  );
}

export function PixPill({ label, tone = 'neutral' }: { label: string; tone?: PixTone }) {
  const { c, k, text } = usePix();
  const fg = tone === 'danger' ? c.danger : tone === 'good' ? c.good : c.muted;
  const bg = tone === 'danger' ? k.dangerBg : tone === 'good' ? k.goodBg : c.track;
  return (
    <View style={[styles.pill, { backgroundColor: bg, borderColor: fg, borderWidth: k.bw }]}>
      <Text style={text(12, fg)}>{label}</Text>
    </View>
  );
}

/** Rows inside one panel, separated by 2 pt lines. */
export function PixList({ children }: { children: ReactNode }) {
  const { k } = usePix();
  const items = (Array.isArray(children) ? children : [children]).flat().filter(Boolean);
  return (
    <PixPanel style={styles.list}>
      {items.map((child, i) => (
        <View key={(child as { key?: string }).key ?? i} style={i > 0 ? { borderTopWidth: k.bw, borderColor: k.border } : null}>{child}</View>
      ))}
    </PixPanel>
  );
}

interface RowProps { title: string; subtitle?: string; right?: ReactNode; onPress?: () => void; selected?: boolean; icon?: SFSymbol; tone?: PixTone; mono?: boolean; a11yExtra?: string }

export function PixRow({ title, subtitle, right, onPress, selected, icon, tone = 'neutral', mono, a11yExtra }: RowProps) {
  const { c, text, t } = usePix();
  const large = useLarge();
  const label = [title, subtitle, a11yExtra].filter(Boolean).join(', ');
  const iconColor = tone === 'danger' ? c.danger : tone === 'good' ? c.good : c.muted;
  const body = (
    <View style={styles.row}>
      {icon && !large ? <SymbolView name={icon} size={18} tintColor={iconColor} fallback={<Text style={text(16, iconColor)}>▪</Text>} /> : null}
      <View style={styles.rowText} accessible={!onPress} accessibilityLabel={onPress ? undefined : label} accessibilityState={!onPress && selected ? { selected } : undefined}>
        <Text style={[text(16), mono ? { fontFamily: t.fonts.mono, fontSize: 14 } : null]} numberOfLines={large ? 4 : 1}>{title}</Text>
        {subtitle ? <Text style={text(13, c.muted)} numberOfLines={large ? 6 : 2}>{subtitle}</Text> : null}
        {large && right ? <View style={styles.rightLarge}>{right}</View> : null}
      </View>
      {large ? null : right}
      {selected ? <Text style={text(18, c.accent)}>■</Text> : null}
      {onPress && !selected ? <Text style={text(18, c.faint)}>›</Text> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={selected ? { selected } : undefined} style={({ pressed }) => ({ backgroundColor: pressed ? c.track : 'transparent' })}>
      {body}
    </Pressable>
  );
}

export function PixTile({ value, label, tone }: { value: number; label: string; tone?: PixTone }) {
  const { c, text } = usePix();
  return (
    <View style={styles.flex} accessible accessibilityLabel={`${value.toLocaleString()} ${label}`}>
      <PixPanel style={styles.tile}>
        <Text style={text(24, tone === 'danger' && value > 0 ? c.danger : c.text)} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>{value.toLocaleString()}</Text>
        <Text style={text(13, c.muted)} numberOfLines={2}>{label}</Text>
      </PixPanel>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 16 },
  title: { marginTop: 8 },
  subtitle: { marginTop: -8 },
  panel: { padding: 16, gap: 8 },
  section: { marginTop: 8 },
  btn: { minHeight: 48, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 1 },
  list: { padding: 0, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, minHeight: 52 },
  rowText: { flex: 1, minWidth: 0 },
  rightLarge: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 },
  tile: { padding: 12, gap: 2 },
});
