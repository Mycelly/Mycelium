import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, type LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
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
import { PixButton, PixList, PixPanel, PixPill, PixRow, PixTitle, type PixTone, usePix } from './kit';
import { usePixelClock } from './motion';
import { buildScene } from './scene';
import { type ParasiteStatus, PixelScene } from './SceneView';
import { MenuButton, MiniStat, PixSheet, type SheetStop } from './Sheet';

const PEEK = 150;
type Section = 'apps' | 'trackers';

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
  const [stop, setStop] = useState<SheetStop>(0);
  const [section, setSection] = useState<Section>('trackers');
  const [only, setOnly] = useState<string | null>(null);
  const [info, setInfo] = useState(false);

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

  const alert = state.kind === 'ready' && !!state.error;

  const companies = useMemo(() => {
    const all = new Set<string>();
    for (const co of live ?? []) all.add(co.company);
    for (const a of appsRows) for (const co of a.companies) all.add(co);
    return [...all];
  }, [live, appsRows]);
  const blocked = companies.filter((co) => statusOf(co) === 'blocked').length;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const stops = useMemo<[number, number, number]>(() => {
    const h = size?.h ?? 800;
    const peek = PEEK;
    return [peek, Math.max(peek + 80, Math.round(h * 0.5)), Math.max(peek + 160, h - insets.top - 56)];
  }, [size?.h, insets.top]);
  const pick = (s: Section) => {
    if (section === s && stop !== 0) return setStop(0);
    setSection(s);
    setOnly(null);
    setStop((v) => (v === 0 ? 1 : v));
  };
  const shownIslands = only ? scene.islands.filter((i) => i.id === only) : scene.islands;

  const trackers = (
    <>
      {only ? <PixButton label="‹ All islands" onPress={() => setOnly(null)} /> : null}
      {shownIslands.map((i) => (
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
                  style={[styles.chip, { borderColor: st === 'needs' ? c.danger : st === 'blocked' ? c.good : c.separator, backgroundColor: c.bg }]}
                >
                  <Text style={text(13, st === 'blocked' ? c.muted : c.text)}>{`${st === 'needs' ? '! ' : ''}${p.company}${st === 'blocked' ? ' · blocked' : ''}`}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      <Text style={text(12, c.muted)}>
        Parasites are tracker companies (up to 3 drawn per creature). Red ! = needs blocking; blocked ones leave. This phone uses live monitoring (no app
        names). Pinch or double-tap the scene to zoom.
      </Text>
    </>
  );
  const apps = (
    <>
      <PixList>
        {scene.islands.map((i) => {
          const needsN = i.parasites.filter((p) => statusOf(p.company) === 'needs').length;
          return (
            <PixRow
              key={i.id}
              title={i.label}
              subtitle={`${plural(i.parasites.length, 'company', 'companies')}${needsN ? ` · ${needsN} need blocking` : ''}`}
              tone={needsN ? 'danger' : 'neutral'}
              onPress={() => { setOnly(i.id); setSection('trackers'); }}
            />
          );
        })}
      </PixList>
      {scene.hiddenApps > 0 ? <PixPill label={`+${scene.hiddenApps} more apps`} /> : null}
      <Text style={text(12, c.muted)}>App islands come only from an imported App Privacy Report. Live monitoring has no app names.</Text>
      <PixButton label={appsRows.length ? 'Report details' : 'Import App Privacy Report'} onPress={() => router.navigate('/report')} />
    </>
  );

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
          <View style={styles.flex} />
          <Pressable
            onPress={() => setInfo((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel="About this data"
            accessibilityState={{ expanded: info }}
            hitSlop={8}
            style={[styles.infoBtn, { borderColor: k.border, borderWidth: k.bw, backgroundColor: info ? c.text : c.bg }]}
          >
            <Text style={text(16, info ? c.bg : c.text)}>i</Text>
          </Pressable>
        </View>
        <PixDeviceLine status={status[0]} tone={status[1]} />
        {line && (demo || alert) ? <Text style={text(12, demo ? c.demoText : c.danger)}>{line}</Text> : null}
        {info ? (
          <>
            {line && !demo && !alert ? <Text style={text(12, c.muted)}>{line}</Text> : null}
            <Text style={text(11, c.muted)}>{noticeFor(src)}</Text>
          </>
        ) : null}
        {state.kind === 'needs-setup' || demoMode ? <PixButton label="Start monitoring" primary onPress={() => router.push('/setup')} /> : null}
      </View>
      {notReady ? (
        <PixPanel style={styles.notReady}>
          <Text style={text(18)}>{notReadyCopy(src && src !== 'demo' ? sourceTitle(src) : 'Monitoring')[state.kind].title}</Text>
          <Text style={text(14, c.muted)}>{state.kind === 'error' ? state.message : notReadyCopy('Monitoring').empty.body}</Text>
          {state.kind === 'error' ? <PixButton label="Try again" onPress={() => void refresh()} /> : null}
        </PixPanel>
      ) : null}
      <PixSheet
        stops={stops}
        stop={stop}
        onStop={setStop}
        bottomInset={0}
        header={
          <>
            <Text style={text(15)} numberOfLines={1}>{companies.length ? `${plural(companies.length, 'company', 'companies')} got lookups` : 'No tracker lookups'}</Text>
            <View style={styles.stats}>
              <MiniStat label={plural(scene.islands.length, 'island', 'islands')} />
              <MiniStat label={plural(companies.length, 'company', 'companies')} />
              <MiniStat label={`${blocked} blocked`} />
            </View>
          </>
        }
        menu={
          <>
            <MenuButton label="Apps" selected={stop !== 0 && section === 'apps'} onPress={() => pick('apps')} />
            <MenuButton label="Trackers" selected={stop !== 0 && section === 'trackers'} onPress={() => pick('trackers')} />
          </>
        }
      >
        {section === 'apps' ? apps : trackers}
      </PixSheet>
      <CompanyCard company={open} category={open ? categories.get(open) : undefined} inLive={!!open && !!live?.some((co) => co.company === open)} onClose={() => setOpen(null)} />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { paddingHorizontal: 16, paddingBottom: 8, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stats: { flexDirection: 'row', gap: 6 },
  island: { gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 2, paddingHorizontal: 10, minHeight: 36, justifyContent: 'center' },
  notReady: { marginHorizontal: 16, marginTop: 12, gap: 8 },
  deviceLine: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  shrink: { flexShrink: 1 },
  flex: { flex: 1 },
  infoBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
