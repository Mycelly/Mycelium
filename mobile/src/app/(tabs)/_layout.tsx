import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../theme';
import { TAB_BAR_HEIGHT, TabBarSpaceContext, tabBarBottom } from '../../ui/soft/Screen';
import { PixelTabBar } from '../../ui/pixel/TabBar';
import { SoftTabBar, TABS } from '../../ui/soft/TabBar';

/** Home, Live, Apps, Settings. Soft: floating pill bar; Pixel: docked pixel bar. Titles are inside the screens. */
export default function TabsLayout() {
  const t = useTheme();
  const pixel = t.design === 'pixel';
  const insets = useSafeAreaInsets(); // real insets here, outside the tab screens
  const space = TAB_BAR_HEIGHT + tabBarBottom(insets.bottom) + 32;
  const screen = (name: string) => ({ title: TABS[name].label });

  return (
    <TabBarSpaceContext.Provider value={space}>
    <Tabs
      tabBar={(props) => (pixel ? <PixelTabBar {...props} /> : <SoftTabBar {...props} />)}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: t.colors.bg } }}
    >
      <Tabs.Screen name="index" options={screen('index')} />
      <Tabs.Screen name="live" options={screen('live')} />
      <Tabs.Screen name="report" options={screen('report')} />
      <Tabs.Screen name="settings" options={screen('settings')} />
    </Tabs>
    </TabBarSpaceContext.Provider>
  );
}
