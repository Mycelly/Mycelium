import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { DEMO_LABEL } from '../mocks';
import { useTheme } from '../theme';
import type { DataState } from './data';

export function DemoBadge() {
  const t = useTheme();
  const isConsole = t.design === 'console';
  const isReport = t.design === 'report';
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: t.colors.demoBg, borderColor: t.colors.demoBorder, borderRadius: isReport ? 0 : 6 },
      ]}
    >
      <Text
        style={{
          color: t.colors.demoText,
          fontSize: isReport || isConsole ? 11 : 12,
          letterSpacing: isReport ? 1 : 0,
          textTransform: isReport || isConsole ? 'uppercase' : 'none',
          fontFamily: isConsole ? t.fonts.mono : undefined,
        }}
      >
        {DEMO_LABEL}
      </Text>
    </View>
  );
}

export function NotReady({ state }: { state: Exclude<DataState, { kind: 'ready' }> }) {
  const t = useTheme();
  const title = state.kind === 'needs-setup' ? 'Connect NextDNS' : 'Live capture is not connected yet';
  const body =
    state.kind === 'needs-setup'
      ? 'Demo mode is off. Add your NextDNS profile ID and API key in Settings to see your own lookups, or turn demo mode back on.'
      : 'Your NextDNS details are saved. Reading live lookups comes in the next update. Turn on demo mode in Settings to see an example.';
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: t.colors.bg }} contentContainerStyle={styles.center}>
      <Text style={[styles.title, { color: t.colors.text, fontFamily: t.fonts.display }]}>{title}</Text>
      <Text style={[styles.body, { color: t.colors.muted }]}>{body}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/settings')}
        style={({ pressed }) => [styles.btn, { backgroundColor: t.colors.accent, borderRadius: t.radius, opacity: pressed ? 0.7 : 1 }]}
      >
        <Text style={{ color: t.colors.onAccent, fontSize: 16, fontWeight: '600' }}>Open Settings</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1 },
  center: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 22, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 21 },
  btn: { alignSelf: 'flex-start', paddingHorizontal: 18, paddingVertical: 11, marginTop: 4 },
});
