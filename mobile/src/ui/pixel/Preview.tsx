import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { DEMO_LABEL } from '../../mocks';
import { appName } from '../apps';
import { useBlocking } from '../blocking';
import { useData } from '../live';
import { byApp, useReport } from '../privacyReport';
import { CompanyCard, PIX } from './CompanyCard';
import { usePixelFont } from './font';
import { usePixelClock } from './motion';
import { buildScene } from './scene';
import { type ParasiteStatus, PixelScene } from './Scene';

/** Pixel design: live scene from real data. Hidden (dev preview only) until Pixel is ready. */
export function PixelPreview() {
  const font = usePixelFont();
  const { width, height } = useWindowDimensions();
  const { clock, still } = usePixelClock();
  const { state } = useData();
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
    if (report.kind === 'ready') for (const c of report.report.summary.companies) m.set(c.company, c.category);
    for (const c of live ?? []) m.set(c.company, c.category);
    return m;
  }, [report, live]);
  const byCompany = useMemo(() => new Map(blocking.companies.map((c) => [c.company, c])), [blocking.companies]);
  const statusOf = useCallback((company: string): ParasiteStatus => {
    const c = byCompany.get(company);
    if (!blocking.available || !c) return 'none';
    return c.needs > 0 ? 'needs' : 'blocked';
  }, [byCompany, blocking.available]);

  const demo = (state.kind === 'ready' && state.demo) || (report.kind === 'ready' && report.report.demo);
  const needs = scene.islands.flatMap((i) => i.parasites).filter((p) => statusOf(p.company) === 'needs').length;
  const label = `Island scene, ${scene.islands.length} islands. Parasites are tracker companies${needs ? `, ${needs} need blocking` : ''}. Pinch to zoom, drag to move.`;
  const txt = (color: string, size = 14) => ({ color, fontFamily: font, fontSize: size, lineHeight: size + 6 });
  const viewW = Math.min(width, 320 * 1.25);
  const viewH = Math.min(600, Math.round(height * 0.52));

  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: PIX.bg }]}>
      <View style={styles.top}>
        {demo ? <Text style={txt('#f3c969')}>{DEMO_LABEL}</Text> : null}
        <PixelScene scene={scene} font={font} label={label} clock={clock} still={still} statusOf={statusOf} onParasite={setOpen} viewW={viewW} viewH={viewH} />
        <Text style={txt(PIX.muted, 12)}>Pinch or double-tap to zoom, drag to look around. Tap a parasite.</Text>
      </View>
      <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
        <View style={styles.legend}>
          {scene.islands.length === 0 ? (
            <Text style={txt(PIX.muted)}>No islands yet. Start monitoring or import an App Privacy Report.</Text>
          ) : (
            scene.islands.map((i) => (
              <View key={i.id} style={styles.row}>
                <Text style={txt(PIX.ink, 16)} accessibilityRole="header">{i.label}</Text>
                {i.parasites.length === 0 ? <Text style={txt(PIX.muted)}>No parasites</Text> : null}
                <View style={styles.chips}>
                  {i.parasites.map((p) => {
                    const st = statusOf(p.company);
                    return (
                      <Pressable
                        key={p.company}
                        onPress={() => setOpen(p.company)}
                        accessibilityRole="button"
                        accessibilityLabel={`${p.company}${st === 'needs' ? ', needs blocking' : st === 'blocked' ? ', blocked' : ''}`}
                        style={[styles.chip, { borderColor: st === 'needs' ? PIX.red : st === 'blocked' ? PIX.green : PIX.line }]}
                      >
                        <Text style={txt(st === 'blocked' ? PIX.muted : PIX.ink, 13)}>{`${st === 'needs' ? '! ' : ''}${p.company}${st === 'blocked' ? ' · blocked' : ''}`}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))
          )}
          {scene.hiddenApps > 0 ? <Text style={txt(PIX.muted)}>{`${scene.hiddenApps} more apps do not fit on the islands.`}</Text> : null}
          <Text style={txt(PIX.muted, 12)}>
            Parasites are tracker companies. Red ! = needs blocking; blocked ones fade away. This phone uses live monitoring (no app
            names); app islands come only from an imported App Privacy Report.
          </Text>
        </View>
      </ScrollView>
      <CompanyCard company={open} category={open ? categories.get(open) : undefined} inLive={!!open && !!live?.some((c) => c.company === open)} font={font} onClose={() => setOpen(null)} />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  top: { paddingTop: 8, gap: 8, alignItems: 'center' },
  content: { paddingTop: 16, paddingBottom: 48, alignItems: 'center' },
  legend: { width: 320, gap: 16, paddingHorizontal: 4 },
  row: { gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 2, paddingHorizontal: 10, minHeight: 36, justifyContent: 'center' },
});
