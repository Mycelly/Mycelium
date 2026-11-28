import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { type SFSymbol, SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../theme';
import { softTokens } from '../../theme/soft';
import { TAB_BAR_HEIGHT } from './Screen';

export const TABS: Record<string, { label: string; icon: SFSymbol; glyph: string }> = {
  index: { label: 'Home', icon: 'house.fill', glyph: '⌂' },
  live: { label: 'Live', icon: 'dot.radiowaves.left.and.right', glyph: '≋' },
  report: { label: 'Apps', icon: 'square.grid.2x2.fill', glyph: '▦' },
  settings: { label: 'Settings', icon: 'gearshape.fill', glyph: '⚙' },
};

/** Floating dark pill tab bar: icon with a text label under it, 44 pt+ touch targets. */
export function SoftTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const t = useTheme();
  const k = softTokens(t.dark);
  const insets = useSafeAreaInsets();

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 8) }]}>
      <View style={[styles.bar, { backgroundColor: k.hero }, k.shadow, t.dark ? { borderWidth: StyleSheet.hairlineWidth, borderColor: k.heroLine } : null]}>
        {state.routes.map((route, i) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const focused = state.index === i;
          const color = focused ? k.heroText : k.heroMuted;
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
              style={({ pressed }) => [styles.item, { opacity: pressed ? 0.6 : 1 }]}
            >
              <View style={[styles.iconWrap, focused && { backgroundColor: k.heroLine }]}>
                <SymbolView name={tab.icon} size={20} tintColor={color} fallback={<Text style={{ color, fontSize: 18 }}>{tab.glyph}</Text>} />
              </View>
              <Text style={[styles.label, { color }]} maxFontSizeMultiplier={1.2} numberOfLines={1}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16 },
  bar: { height: TAB_BAR_HEIGHT, borderRadius: 32, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  item: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 2 },
  iconWrap: { width: 40, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11, fontWeight: '600' },
});
