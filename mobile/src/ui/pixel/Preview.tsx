import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { DEMO_LABEL } from '../../mocks';
import { appName } from '../apps';
import { useData } from '../live';
import { byApp, useReport } from '../privacyReport';
import { usePixelFont } from './font';
import { buildScene } from './scene';
import { PixelScene } from './Scene';

const INK = '#fff7e6';
const MUTED = '#c9b8a6';
const BG = '#2a1e2e';

/** Pixel design, step 7: still scene from real data. Hidden (dev preview only) until Pixel is ready. */
export function PixelPreview() {
  const font = usePixelFont();
  const { state } = useData();
  const { state: report } = useReport();
  const live = state.kind === 'ready' ? state.summary.companies : null;
  const appsRows = useMemo(() => (report.kind === 'ready' ? byApp(report.report.contacts).filter((a) => a.trackerHits > 0) : []), [report]);
  const scene = useMemo(
    () => buildScene(live, appsRows.map((a) => ({ app: a.app, label: appName(a.app) ?? a.app, companies: a.companies }))),
    [live, appsRows],
  );
  const demo = (state.kind === 'ready' && state.demo) || (report.kind === 'ready' && report.report.demo);
  const parasites = scene.islands.reduce((n, i) => n + i.parasites.length, 0);
  const label = `Island scene: ${scene.islands.length} islands, ${parasites} tracker companies shown as parasites.`;
  const txt = (color: string, size = 14) => ({ color, fontFamily: font, fontSize: size, lineHeight: size + 6 });

  return (
    <ScrollView style={{ backgroundColor: BG }} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      {demo ? <Text style={txt('#f3c969')}>{DEMO_LABEL}</Text> : null}
      <PixelScene scene={scene} font={font} label={label} />
      <View style={styles.legend}>
        {scene.islands.length === 0 ? (
          <Text style={txt(MUTED)}>No islands yet. Start monitoring or import an App Privacy Report.</Text>
        ) : (
          scene.islands.map((i) => (
            <View key={i.id} style={styles.row} accessible>
              <Text style={txt(INK, 16)}>{i.label}</Text>
              <Text style={txt(MUTED)}>{i.parasites.length ? i.parasites.map((p) => p.company).join(', ') : 'No parasites'}</Text>
            </View>
          ))
        )}
        {scene.hiddenApps > 0 ? <Text style={txt(MUTED)}>{`${scene.hiddenApps} more apps do not fit on the islands.`}</Text> : null}
        <Text style={txt(MUTED, 12)}>Parasites are tracker companies. This phone uses live monitoring (no app names); app islands come only from an imported App Privacy Report.</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingVertical: 16, gap: 16, alignItems: 'center' },
  legend: { width: 320, gap: 12, paddingHorizontal: 4 },
  row: { gap: 2 },
});
