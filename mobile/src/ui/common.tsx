import { router } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, type RefreshControlProps, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';

import { sourceName } from '../capture';
import { useTheme } from '../theme';
import { type DataState, noticeFor, sourceTitle } from './data';
import { useData, useSource } from './live';

/** Forwards style/children: react-native-web (and Android) render the ScrollView as this control's child. */
export function Refresh(props: Partial<RefreshControlProps>) {
  const t = useTheme();
  const { refreshing, refresh } = useData();
  return <RefreshControl {...props} refreshing={refreshing} onRefresh={() => void refresh()} tintColor={t.colors.muted} colors={[t.colors.accent]} />;
}

const copy = (source: string) => ({
  'needs-setup': {
    title: 'Start monitoring',
    body: 'Demo mode is off. Start monitoring to see the lookups from This phone, or turn demo mode back on in Settings.',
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
  const source = src && src !== 'demo' ? sourceTitle(src) : 'Monitoring';
  if (state.kind === 'loading') {
    return (
      <>
        <ActivityIndicator color={t.colors.muted} />
        <Text style={[styles.body, styles.centerText, { color: t.colors.muted }]}>{`Loading lookups from ${src && src !== 'demo' ? sourceName(src) : 'monitoring'}…`}</Text>
      </>
    );
  }

  const { title, body } = copy(source)[state.kind];
  const live = state.kind !== 'needs-setup';
  return (
    <>
      <Text style={[styles.title, { color: t.colors.text, fontFamily: t.fonts.display }]}>{title}</Text>
      <Text style={[styles.body, { color: state.kind === 'error' ? t.colors.text : t.colors.muted }]}>
        {state.kind === 'error' ? state.message : body}
      </Text>
      <View style={styles.btns}>
        {state.kind === 'error' && <Button label="Try again" primary onPress={() => void refresh()} />}
        {state.kind === 'needs-setup' && <Button label="Start monitoring" primary onPress={() => router.push('/setup')} />}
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

const styles = StyleSheet.create({
  center: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 22, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 21 },
  centerText: { textAlign: 'center' },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  btn: { paddingHorizontal: 18, paddingVertical: 11, borderWidth: 1 },
  note: { fontSize: 13, lineHeight: 18, marginTop: 12 },
});

export const notReadyContentStyle = styles.center;
