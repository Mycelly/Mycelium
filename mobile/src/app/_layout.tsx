import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { makeTheme, ThemeContext } from '../theme';
import { PIXEL_FONT } from '../theme/pixel';
import { BlockingProvider } from '../ui/blocking';
import { BootScreen } from '../ui/BootScreen';
import { DataProvider } from '../ui/live';
import { PrefsProvider, usePrefs } from '../ui/prefs';
import { ReportProvider } from '../ui/privacyReport';
import { ViewChooserScreen } from '../ui/ViewChooser';
import { installWebAlert } from '../ui/webAlert';

installWebAlert();

function ThemedStack() {
  const { ready, design, viewChosen } = usePrefs();
  const scheme = useColorScheme();
  const [fontReady, fontError] = useFonts({ [PIXEL_FONT]: require('../../assets/pixel/PixelifySans.ttf') });
  const t = useMemo(() => makeTheme(design, scheme === 'dark', fontReady), [design, scheme, fontReady]);
  // Root view colour behind every screen and transition, so nothing flashes white in dark mode.
  useEffect(() => { void SystemUI.setBackgroundColorAsync(t.colors.bg); }, [t.colors.bg]);
  // Pixel waits for its font too, so text does not jump from the system font.
  const booting = !ready || (design === 'pixel' && !fontReady && !fontError);
  if (booting) return <><StatusBar style={t.dark ? 'light' : 'dark'} /><BootScreen t={t} /></>;
  const c = t.colors;
  if (!viewChosen) {
    return (
      <ThemeContext.Provider value={t}>
        <StatusBar style={t.dark ? 'light' : 'dark'} />
        <ViewChooserScreen />
      </ThemeContext.Provider>
    );
  }

  return (
    <ThemeContext.Provider value={t}>
      <DataProvider>
      <BlockingProvider>
      <ReportProvider>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.accent,
          headerTitleStyle: { color: c.text, fontFamily: t.fonts.display },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.bg },
          headerLargeTitleShadowVisible: false,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Home' }} />
        <Stack.Screen name="company/[name]" options={{ headerBackTitle: 'Back' }} />
        <Stack.Screen name="apps" options={{ title: 'Apps and trackers', headerBackTitle: 'Back' }} />
        <Stack.Screen name="blocklist" options={{ title: 'Block list', headerBackTitle: 'Back' }} />
        <Stack.Screen name="setup" options={{ title: 'Start monitoring' }} />
        <Stack.Screen name="app-check" options={{ title: 'App check' }} />
      </Stack>
      </ReportProvider>
      </BlockingProvider>
      </DataProvider>
    </ThemeContext.Provider>
  );
}

export default function RootLayout() {
  return (
    <PrefsProvider>
      <ThemedStack />
    </PrefsProvider>
  );
}
