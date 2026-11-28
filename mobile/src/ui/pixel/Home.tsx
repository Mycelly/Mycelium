import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, type LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sourceName } from '../../capture';
import { DEMO_LABEL } from '../../mocks';
import { appName } from '../apps';
import { useBlocking } from '../blocking';
import { notReadyCopy } from '../common';
import { noticeFor, sourceTitle, timeAgo } from '../data';
import { useShownDevice } from '../device';
import { useData, useSource } from '../live';
import { usePrefs } from '../prefs';
import { byApp, useReport } from '../privacyReport';
import { CompanyCard } from './CompanyCard';
import { PixButton, PixPanel, PixPill, PixTitle, type PixTone, usePix } from './kit';
import { usePixelClock } from './motion';
import { buildScene } from './scene';
import { type ParasiteStatus, PixelScene } from './Scene';

/** Device + monitoring status under a Pixel title. */
export function PixDeviceLine({ status, tone }: { status: string; tone: PixTone }) {
  const { text } = usePix();
  const device = useShownDevice();
  return (
    <View style={styles.deviceLine}>
      <Text style={[text(17), styles.shrink]} numberOfLines={1}>{device.name}</Text>
      <PixPill label={status} tone={tone} />
    </View>
  );
}

/** Pixel Home: the island scene (This phone + apps from an imported report), parasites = tracker companies. */
export function PixelHome() {
  const { c, k, text } = usePix();
  const insets = useSafeAreaInsets();
  const { clock, still } = usePixelClock();
  const { state, refreshing, refresh, reloadIfStale } = useData();
  useFocusEffect(useCallback(() => reloadIfStale(), [reloadIfStale]));
  const { demo: demoMode } = usePrefs();
  const src = useSource();
  const { state: report } = useReport();
  const blocking = useBlocking();
  const [open, setOpen] = useState<string | null>(null);

  const live = state.kind === 'ready' ? state.summary.companies : null;
  const appsRows = useMemo(() => (report.kind === 'ready' ? byApp(report.report.contacts).filter((a) => a.trackerHits > 0) : []), [report]);
  const scene = useMemo(
    () => buildScene(live, appsRows.map((a) => ({ app: a.app, label: appName(a.app) ?? a.app, companies: a.companies }))),
    [live, appsRows],
  );
  const categories = useMemo(() => {
    const m = new Map<string, string>();
    if (report.kind === 'ready') for (const co of report.report.summary.companies) m.set(co.company, co.category);
    for (const co of live ?? []) m.set(co.company, co.category);
    return m;
  }, [report, live]);
  const byCompany = useMemo(() => new Map(blocking.companies.map((co) => [co.company, co])), [blocking.companies]);
  const statusOf = useCallback((company: string): ParasiteStatus => {
    const co = byCompany.get(company);
    if (!blocking.available || !co) return 'none';
    return co.needs > 0 ? 'needs' : 'blocked';
  }, [byCompany, blocking.available]);

  const status: [string, PixTone] =
    state.kind === 'needs-setup' ? ['Not set up', 'neutral']
    : demoMode ? ['Demo data', 'neutral']
    : state.kind === 'error' ? ['Not reachable', 'danger']
    : ['Monitoring on', 'good'];
  const demo = (state.kind === 'ready' && state.demo) || (report.kind === 'ready' && report.report.demo);
  const needs = scene.islands.flatMap((i) => i.parasites).filter((p) => statusOf(p.company) === 'needs').length;
  const label = `Island scene, ${scene.islands.length} islands. Parasites are tracker companies${needs ? `, ${needs} need blocking` : ''}. Pinch to zoom, drag to move.`;
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    if (!size || Math.round(w) !== size.w || Math.round(h) !== size.h) setSize({ w: Math.round(w), h: Math.round(h) });
  };
  const notReady = state.kind === 'error' || state.kind === 'empty';
  const line =
    demo ? DEMO_LABEL
    : state.kind === 'ready' ? (state.error ? `Refresh failed: ${state.error}` : `Live from ${src && src !== 'demo' ? sourceName(src) : 'monitoring'} · last 24 hours · updated ${timeAgo(state.summary.updatedAt)}`)
    : null;

  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: c.bg }]}>
      <View style={StyleSheet.absoluteFill} onLayout={onLayout}>
        {size ? (
          <PixelScene key={`${size.w}x${size.h}`} scene={scene} font={text(10).fontFamily} label={label} clock={clock} still={still} statusOf={statusOf} onParasite={setOpen} viewW={size.w} viewH={size.h} />
        ) : null}
      </View>
      <View style={[styles.top, { paddingTop: insets.top + 4, backgroundColor: c.surface, borderBottomColor: k.border, borderBottomWidth: k.bw }]}>
        <View style={styles.titleRow}>
          <PixTitle title="Home" />
          {state.kind === 'loading' || refreshing ? <ActivityIndicator color={c.muted} /> : null}
        </View>
        <PixDeviceLine status={status[0]} tone={status[1]} />
        {line ? <Text style={text(12, demo ? c.demoText : state.kind === 'ready' && state.error ? c.danger : c.muted)}>{line}</Text> : null}
        <Text style={text(11, c.muted)}>{noticeFor(src)}</Text>
        {state.kind === 'needs-setup' || demoMode ? <PixButton label="Start monitoring" primary onPress={() => router.push('/setup')} /> : null}
      </View>
      {notReady ? (
        <PixPanel style={styles.notReady}>
          <Text style={text(18)}>{notReadyCopy(src && src !== 'demo' ? sourceTitle(src) : 'Monitoring')[state.kind].title}</Text>
          <Text style={text(14, c.muted)}>{state.kind === 'error' ? state.message : notReadyCopy('Monitoring').empty.body}</Text>
          {state.kind === 'error' ? <PixButton label="Try again" onPress={() => void refresh()} /> : null}
        </PixPanel>
      ) : null}
      <CompanyCard company={open} category={open ? categories.get(open) : undefined} inLive={!!open && !!live?.some((co) => co.company === open)} onClose={() => setOpen(null)} />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { paddingHorizontal: 16, paddingBottom: 8, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  notReady: { marginHorizontal: 16, marginTop: 12, gap: 8 },
  deviceLine: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  shrink: { flexShrink: 1 },
});
