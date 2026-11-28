import { Tabs } from 'expo-router/js-tabs';
import { SymbolView } from 'expo-symbols';
import { type ColorValue, Text } from 'react-native';

import { useTheme } from '../../theme';
import { SoftTabBar, TABS } from '../../ui/soft/TabBar';

/** Home, Live, Apps, Settings. Soft: floating pill bar, titles inside the screens. Native: system bar and headers. */
export default function TabsLayout() {
  const t = useTheme();
  const c = t.colors;
  const soft = t.design === 'soft';
  const icon = (name: string) => ({ color, size }: { color: ColorValue; size: number }) => (
    <SymbolView name={TABS[name].icon} size={size} tintColor={color} fallback={<Text style={{ color, fontSize: size * 0.8 }}>{TABS[name].glyph}</Text>} />
  );
  const screen = (name: string) => ({ title: TABS[name].label, tabBarLabel: TABS[name].label, tabBarIcon: icon(name) });

  return (
    <Tabs
      tabBar={soft ? (props) => <SoftTabBar {...props} /> : undefined}
      screenOptions={{
        headerShown: !soft,
        headerStyle: { backgroundColor: c.bg },
        headerTitleStyle: { color: c.text },
        headerShadowVisible: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.separator },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={screen('index')} />
      <Tabs.Screen name="live" options={screen('live')} />
      <Tabs.Screen name="report" options={screen('report')} />
      <Tabs.Screen name="settings" options={screen('settings')} />
    </Tabs>
  );
}
