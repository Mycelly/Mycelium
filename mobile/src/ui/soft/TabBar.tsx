import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { type SFSymbol, SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../theme';
import { softTokens } from '../../theme/soft';
import { TAB_BAR_HEIGHT, tabBarBottom } from './Screen';

export const TABS: Record<string, { label: string; icon: SFSymbol; glyph: string }> = {
  index: { label: 'Home', icon: 'house.fill', glyph: '⌂' },
  live: { label: 'Live', icon: 'dot.radiowaves.left.and.right', glyph: '≋' },
  report: { label: 'Apps', icon: 'square.grid.2x2.fill', glyph: '▦' },
  settings: { label: 'Settings', icon: 'gearshape.fill', glyph: '⚙' },
};

const glass = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

/** iOS-style floating tab bar: Liquid Glass on iOS 26 (solid fallback), SF Symbol over a 10 pt label, accent when chosen. */
export function SoftTabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const t = useTheme();
  const k = softTokens(t.dark);
  const c = t.colors;

  const items = state.routes.map((route, i) => {
    const tab = TABS[route.name];
    if (!tab) return null;
    const focused = state.index === i;
    const color = focused ? c.accent : c.text;
    const onPress = () => {
      const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !e.defaultPrevented) navigateToTab(route.key);
    };
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={tab.label}
        onPress={onPress}
        style={({ pressed }) => [styles.item, focused && { backgroundColor: k.neutralBg }, { opacity: pressed ? 0.6 : 1 }]}
      >
        <SymbolView name={tab.icon} size={22} tintColor={color} fallback={<Text style={{ color, fontSize: 18 }}>{tab.glyph}</Text>} />
        <Text style={[styles.label, { color }]} maxFontSizeMultiplier={1.2} numberOfLines={1}>{tab.label}</Text>
      </Pressable>
    );
  });

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: tabBarBottom(insets.bottom) }]}>
      {glass ? (
        <GlassView glassEffectStyle="regular" colorScheme={t.dark ? 'dark' : 'light'} style={styles.bar}>{items}</GlassView>
      ) : (
        <View style={[styles.bar, { backgroundColor: c.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: c.separator }, k.shadow]}>{items}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16 },
  bar: { height: TAB_BAR_HEIGHT, borderRadius: TAB_BAR_HEIGHT / 2, borderCurve: 'continuous', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, overflow: 'hidden' },
  item: { flex: 1, height: TAB_BAR_HEIGHT - 12, borderRadius: (TAB_BAR_HEIGHT - 12) / 2, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontSize: 10, fontWeight: '500' },
});
