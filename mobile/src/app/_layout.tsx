import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { makeTheme, ThemeContext } from '../theme';
import { PIXEL_FONT } from '../theme/pixel';
import { BlockingProvider } from '../ui/blocking';
import { DataProvider } from '../ui/live';
import { PrefsProvider, usePrefs } from '../ui/prefs';
import { ReportProvider } from '../ui/privacyReport';

function ThemedStack() {
  const { ready, design } = usePrefs();
  const scheme = useColorScheme();
  const [fontReady] = useFonts({ [PIXEL_FONT]: require('../../assets/pixel/PixelifySans.ttf') });
  const t = useMemo(() => makeTheme(design, scheme === 'dark', fontReady), [design, scheme, fontReady]);
  if (!ready) return null;
  const c = t.colors;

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
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Home' }} />
        <Stack.Screen name="company/[name]" options={{ headerBackTitle: 'Home' }} />
        <Stack.Screen name="setup" options={{ title: 'Start monitoring' }} />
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
