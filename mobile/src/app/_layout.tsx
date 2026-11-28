import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { makeTheme, ThemeContext } from '../theme';
import { BlockingProvider } from '../ui/blocking';
import { DataProvider } from '../ui/live';
import { PrefsProvider, usePrefs } from '../ui/prefs';
import { ReportProvider } from '../ui/privacyReport';

function ThemedStack() {
  const { ready, design } = usePrefs();
  const scheme = useColorScheme();
  const t = useMemo(() => makeTheme(design, scheme === 'dark'), [design, scheme]);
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
          headerTitleStyle: { color: c.text },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Home' }} />
        <Stack.Screen name="company/[name]" options={{ headerBackTitle: 'Home' }} />
        <Stack.Screen name="setup" options={{ title: 'Start monitoring' }} />
        <Stack.Screen name="pixel-preview" options={{ title: 'Pixel preview' }} />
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
