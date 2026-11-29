import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { TABS } from '../soft/TabBar';
import { usePix } from './kit';

/** Docked pixel tab bar: 2 pt top border, the chosen tab is an inverted block. Takes layout space (not floating). */
export function PixelTabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { c, k, text } = usePix();
  return (
    <View style={[styles.bar, { backgroundColor: c.surface, borderTopColor: k.border, borderTopWidth: k.bw, paddingBottom: Math.max(insets.bottom, 6) }]}>
      {state.routes.map((route, i) => {
        const tab = TABS.detailed[route.name];
        if (!tab) return null;
        const focused = state.index === i;
        const fg = focused ? c.surface : c.muted;
        const onPress = () => {
          const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !e.defaultPrevented) navigateToTab(route.key);
        };
        return (
          <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={tab.label} onPress={onPress} style={styles.item}>
            <View style={[styles.block, focused && { backgroundColor: k.border }]}>
              <SymbolView name={tab.icon} size={18} tintColor={fg} fallback={<Text style={text(16, fg)}>{tab.glyph}</Text>} />
              <Text style={text(12, fg)} maxFontSizeMultiplier={1.2} numberOfLines={1}>{tab.label}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', paddingTop: 6, paddingHorizontal: 8 },
  item: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  block: { alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4, gap: 1 },
});
