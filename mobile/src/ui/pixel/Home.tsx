import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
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
  const { c, text } = usePix();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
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
  const viewW = Math.min(width, 400);
  const viewH = Math.min(600, Math.round(height * 0.46));

  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: c.bg }]}>
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <PixTitle title="Home" />
        <PixDeviceLine status={status[0]} tone={status[1]} />
      </View>
      <PixelScene scene={scene} font={text(10).fontFamily} label={label} clock={clock} still={still} statusOf={statusOf} onParasite={setOpen} viewW={viewW} viewH={viewH} />
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={c.muted} />}
      >
        {demo ? <Text style={text(13, c.demoText)}>{DEMO_LABEL}</Text> : null}
        {state.kind === 'ready' && !state.demo ? (
          <Text style={text(13, state.error ? c.danger : c.muted)}>
            {state.error ? `Refresh failed: ${state.error}` : `Live from ${src && src !== 'demo' ? sourceName(src) : 'monitoring'} · last 24 hours · updated ${timeAgo(state.summary.updatedAt)}`}
          </Text>
        ) : null}
        {state.kind === 'needs-setup' || demoMode ? <PixButton label="Start monitoring" primary onPress={() => router.push('/setup')} /> : null}
        {state.kind === 'loading' ? <ActivityIndicator color={c.muted} /> : null}
        {state.kind === 'error' || state.kind === 'empty' ? (
          <PixPanel>
            <Text style={text(18)}>{notReadyCopy(src && src !== 'demo' ? sourceTitle(src) : 'Monitoring')[state.kind].title}</Text>
            <Text style={text(14, c.muted)}>{state.kind === 'error' ? state.message : notReadyCopy('Monitoring').empty.body}</Text>
            {state.kind === 'error' ? <PixButton label="Try again" onPress={() => void refresh()} /> : null}
          </PixPanel>
        ) : null}

        {scene.islands.map((i) => (
          <View key={i.id} style={styles.island}>
            <Text style={text(17)} accessibilityRole="header">{i.label}</Text>
            {i.parasites.length === 0 ? <Text style={text(13, c.muted)}>No parasites</Text> : null}
            <View style={styles.chips}>
              {i.parasites.map((p) => {
                const st = statusOf(p.company);
                return (
                  <Pressable
                    key={p.company}
                    onPress={() => setOpen(p.company)}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.company}${st === 'needs' ? ', needs blocking' : st === 'blocked' ? ', blocked' : ''}`}
                    style={[styles.chip, { borderColor: st === 'needs' ? c.danger : st === 'blocked' ? c.good : c.separator, backgroundColor: c.surface }]}
                  >
                    <Text style={text(13, st === 'blocked' ? c.muted : c.text)}>{`${st === 'needs' ? '! ' : ''}${p.company}${st === 'blocked' ? ' · blocked' : ''}`}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
        {scene.hiddenApps > 0 ? <Text style={text(13, c.muted)}>{`${scene.hiddenApps} more apps do not fit on the islands. See Apps.`}</Text> : null}
        <Text style={text(12, c.muted)}>
          Parasites are tracker companies. Red ! = needs blocking; blocked ones fade away. This phone uses live monitoring (no app
          names); app islands come only from an imported App Privacy Report (Apps tab). Pinch or double-tap the scene to zoom.
        </Text>
        <Text style={text(12, c.muted)}>{noticeFor(src)}</Text>
      </ScrollView>
      <CompanyCard company={open} category={open ? categories.get(open) : undefined} inLive={!!open && !!live?.some((co) => co.company === open)} onClose={() => setOpen(null)} />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { paddingHorizontal: 16, paddingBottom: 12, gap: 4 },
  deviceLine: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  shrink: { flexShrink: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 16 },
  island: { gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 2, paddingHorizontal: 10, minHeight: 36, justifyContent: 'center' },
});
