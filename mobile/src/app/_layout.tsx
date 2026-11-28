import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, useColorScheme } from 'react-native';

import { makeTheme, ThemeContext } from '../theme';
import { BlockingProvider } from '../ui/blocking';
import { greeting } from '../ui/data';
import { DataProvider } from '../ui/live';
import { PrefsProvider, usePrefs } from '../ui/prefs';
import { ReportProvider } from '../ui/privacyReport';

function ThemedStack() {
  const { ready, design } = usePrefs();
  const scheme = useColorScheme();
  const t = makeTheme(design, scheme === 'dark');
  if (!ready) return null;

  const c = t.colors;
  const isNative = t.design === 'native';
  const isSoft = t.design === 'soft';
  const titleFont = t.design === 'report' ? t.fonts.display : t.design === 'console' ? t.fonts.mono : undefined;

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
          headerTitleStyle: { color: c.text, fontFamily: titleFont },
          headerLargeTitleEnabled: isNative || isSoft,
          headerLargeStyle: { backgroundColor: c.bg },
          headerLargeTitleStyle: { color: c.text },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Screen
          name="index"
          options={{
            title: isNative ? 'Overview' : isSoft ? greeting() : 'Mycelium',
            headerRight: () => (
              <Pressable accessibilityRole="button" accessibilityLabel="Settings" hitSlop={10} onPress={() => router.push('/settings')}>
                <SymbolView
                  name={{ ios: 'gearshape' }}
                  size={22}
                  tintColor={c.accent}
                  fallback={<Text style={{ color: c.accent, fontSize: 17, fontFamily: titleFont }}>Settings</Text>}
                />
              </Pressable>
            ),
          }}
        />
        <Stack.Screen name="company/[name]" options={{ headerLargeTitleEnabled: false, headerBackTitle: 'Overview' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="report" options={{ title: 'App Privacy Report', headerLargeTitleEnabled: false }} />
        <Stack.Screen name="live" options={{ title: 'Live', headerLargeTitleEnabled: false }} />
        <Stack.Screen name="soft-preview" options={{ title: 'Soft preview', headerLargeTitleEnabled: false }} />
        <Stack.Screen name="setup" options={{ title: 'Set up live capture', headerLargeTitleEnabled: false }} />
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
