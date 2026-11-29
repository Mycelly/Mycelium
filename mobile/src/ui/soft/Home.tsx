import { type SFSymbol, SymbolView } from 'expo-symbols';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { sourceName } from '../../capture';
import { useTheme } from '../../theme';
import { type NotReadyState, notReadyCopy } from '../common';
import { noticeFor, sourceTitle } from '../data';
import { useShownDevice } from '../device';
import { useData, useSource } from '../live';
import { usePrefs } from '../prefs';
import { Card } from './Card';
import { DotMatrix } from './DotMatrix';
import { Pill, SoftButton, type Tone } from './parts';

export const CATEGORY_ICON: Record<string, { icon: SFSymbol; glyph: string }> = {
  ads: { icon: 'megaphone.fill', glyph: 'A' },
  analytics: { icon: 'chart.bar.fill', glyph: 'M' },
  social: { icon: 'person.2.fill', glyph: 'S' },
  fingerprinting: { icon: 'touchid', glyph: 'F' },
};
export const iconFor = (category: string) => CATEGORY_ICON[category] ?? { icon: 'circle.fill' as SFSymbol, glyph: '•' };
export const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
export const openCompany = (name: string) => router.push({ pathname: '/company/[name]', params: { name } });

/** Device + monitoring status under the title. */
export function DeviceLine({ status, tone }: { status: string; tone: Tone }) {
  const t = useTheme();
  const device = useShownDevice();
  return (
    <View style={styles.deviceLine}>
      <SymbolView name={device.self ? 'iphone' : device.name === 'Demo data' ? 'theatermasks.fill' : device.name === 'NextDNS profile' ? 'network' : 'desktopcomputer'} size={17} tintColor={t.colors.text} />
      <Text style={[styles.device, { color: t.colors.text }]} numberOfLines={1}>{device.name}</Text>
      <Pill label={status} tone={tone} />
    </View>
  );
}

/** Home status pill for every view, and whether "Start monitoring" is the main action. Reloads stale data on focus. */
export function useHomeStatus() {
  const { state, reloadIfStale } = useData();
  useFocusEffect(useCallback(() => reloadIfStale(), [reloadIfStale]));
  const { demo } = usePrefs();
  const status: [string, Tone] =
    state.kind === 'needs-setup' ? ['Not set up', 'neutral']
    : demo ? ['Demo data', 'neutral']
    : state.kind === 'error' ? ['Not reachable', 'danger']
    : state.kind === 'loading' ? ['Loading', 'neutral']
    : ['Monitoring on', 'good'];
  return { state, status, showStart: state.kind === 'needs-setup' || demo };
}

/** Loading / not set up / empty / error. Not set up has no second button: "Start monitoring" is above. */
export function HomeNotReady({ state }: { state: NotReadyState }) {
  const t = useTheme();
  const { refresh } = useData();
  const src = useSource();

  if (state.kind === 'loading') {
    return (
      <Card index={0} style={styles.center}>
        <ActivityIndicator color={t.colors.muted} />
        <Text style={[styles.body, styles.centerText, { color: t.colors.muted }]}>
          {`Loading lookups from ${src && src !== 'demo' ? sourceName(src) : 'monitoring'}…`}
        </Text>
      </Card>
    );
  }

  const { title, body } = notReadyCopy(src && src !== 'demo' ? sourceTitle(src) : 'Monitoring')[state.kind];
  return (
    <>
      <Card index={0} style={styles.stateCard}>
        <DotMatrix cols={14} rows={5} dot={5} gap={6} color={state.kind === 'error' ? t.colors.danger : t.colors.text} />
        <Text style={[styles.stateTitle, { color: t.colors.text }]}>{state.kind === 'needs-setup' ? 'See what This phone looks up' : title}</Text>
        <Text style={[styles.body, { color: state.kind === 'error' ? t.colors.text : t.colors.muted }]}>
          {state.kind === 'error' ? state.message
            : state.kind === 'needs-setup' ? 'Start monitoring to see which domains and tracking companies This phone contacts. Demo mode in Settings shows example data.'
            : body}
        </Text>
        {state.kind === 'error' ? <SoftButton label="Try again" icon="arrow.clockwise" primary onPress={() => void refresh()} /> : null}
      </Card>
      <Text style={[styles.notice, { color: t.colors.muted }]}>{noticeFor(src)}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  deviceLine: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  device: { fontSize: 17, fontWeight: '600', flexShrink: 1 },
  meta: { gap: 4 },
  metaText: { fontSize: 13, lineHeight: 18 },
  body: { fontSize: 17, lineHeight: 22 },
  notice: { fontSize: 13, lineHeight: 18 },
  center: { alignItems: 'center', gap: 16, paddingVertical: 32 },
  centerText: { textAlign: 'center' },
  stateCard: { gap: 16, padding: 24 },
  stateTitle: { fontSize: 17, fontWeight: '600' },
});
