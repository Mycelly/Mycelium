import { router } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { sourceName } from '../capture';
import { DEMO_LABEL } from '../mocks';
import { useTheme } from '../theme';
import { type DataState, noticeFor, sourceTitle, timeAgo } from './data';
import { useData, useSource } from './live';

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

export function Refresh() {
  const t = useTheme();
  const { refreshing, refresh } = useData();
  return <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={t.colors.muted} colors={[t.colors.accent]} />;
}

const copy = (source: string) => ({
  'needs-setup': {
    title: 'Set up live capture',
    body: 'Demo mode is off. Set up live capture (the Mycelium server or NextDNS) to see your own lookups, or turn demo mode back on in Settings.',
  },
  empty: {
    title: 'No lookups yet',
    body: `${source} has no lookups from the last 24 hours. Check that the DNS profile is installed and turned on (iPhone) or that Private DNS is set (Android), use the phone for a minute, then pull down to refresh.`,
  },
  error: { title: 'Could not load lookups', body: '' },
});

/** Title and body for setup / empty / error, shared by every design. */
export const notReadyCopy = copy;

export type NotReadyState = Exclude<DataState, { kind: 'ready' }>;

export function NotReady({ state }: { state: NotReadyState }) {
  const t = useTheme();
  const live = state.kind !== 'needs-setup' && state.kind !== 'loading';
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: t.colors.bg }}
      contentContainerStyle={notReadyContentStyle}
      refreshControl={live ? <Refresh /> : undefined}
    >
      <NotReadyContent state={state} />
    </ScrollView>
  );
}

/** Loading / setup / empty / error content without its own ScrollView. */
export function NotReadyContent({ state }: { state: NotReadyState }) {
  const t = useTheme();
  const { refresh } = useData();
  const src = useSource();
  const source = src && src !== 'demo' ? sourceTitle(src) : 'Live capture';
  if (state.kind === 'loading') {
    return (
      <>
        <ActivityIndicator color={t.colors.muted} />
        <Text style={[styles.body, styles.centerText, { color: t.colors.muted }]}>{`Loading lookups from ${src && src !== 'demo' ? sourceName(src) : 'live capture'}…`}</Text>
      </>
    );
  }

  const { title, body } = copy(source)[state.kind];
  const live = state.kind !== 'needs-setup';
  const titleFont = t.design === 'console' ? t.fonts.mono : t.fonts.display;
  return (
    <>
      <Text style={[styles.title, { color: t.colors.text, fontFamily: titleFont, fontWeight: t.design === 'report' ? '400' : '700' }]}>
        {t.design === 'console' ? `> ${title.toLowerCase()}` : title}
      </Text>
      <Text style={[styles.body, { color: state.kind === 'error' ? t.colors.text : t.colors.muted }]}>
        {state.kind === 'error' ? state.message : body}
      </Text>
      <View style={styles.btns}>
        {state.kind === 'error' && <Button label="Try again" primary onPress={() => void refresh()} />}
        {state.kind === 'needs-setup' && <Button label="Set up live capture" primary onPress={() => router.push('/setup')} />}
        <Button label="Open Settings" primary={state.kind === 'empty'} onPress={() => router.push('/settings')} />
      </View>
      {live && <Text style={[styles.note, { color: t.colors.muted }]}>{noticeFor(src)}</Text>}
    </>
  );
}

export function Button({ label, primary, onPress }: { label: string; primary?: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        { borderRadius: t.radius, opacity: pressed ? 0.7 : 1, borderColor: t.colors.accent },
        primary && { backgroundColor: t.colors.accent },
      ]}
    >
      <Text style={{ color: primary ? t.colors.onAccent : t.colors.accent, fontSize: 16, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

/** Live-only line on top of the overview: source, window, freshness, and a failed refresh. */
export function LiveHeader({ updatedAt, error }: { updatedAt: string; error?: string }) {
  const t = useTheme();
  const src = useSource();
  const name = src && src !== 'demo' ? sourceTitle(src) : 'Live capture';
  return (
    <View style={styles.live}>
      <Text style={[styles.liveText, { color: t.colors.muted }]}>
        {`Live from ${src && src !== 'demo' ? sourceName(src) : 'live capture'} · last 24 hours · updated ${timeAgo(updatedAt)}. ${name} receives these lookups.`}
      </Text>
      {error && <Text style={[styles.liveText, { color: t.colors.text }]}>{`Refresh failed: ${error} Showing the last result.`}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1 },
  center: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 22, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 21 },
  centerText: { textAlign: 'center' },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  btn: { paddingHorizontal: 18, paddingVertical: 11, borderWidth: 1 },
  note: { fontSize: 13, lineHeight: 18, marginTop: 12 },
  live: { marginBottom: 14, gap: 4 },
  liveText: { fontSize: 13, lineHeight: 18 },
});

export const notReadyContentStyle = styles.center;
