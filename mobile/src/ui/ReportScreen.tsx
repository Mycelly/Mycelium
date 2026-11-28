import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../theme';
import { Button, DemoBadge } from './common';
import { categoryLabel } from './data';
import { Group, Note, Row, SectionHeader } from './native/list';
import { usePrefs } from './prefs';
import { appName } from './apps';
import { byApp, dateRange, type Report, useReport } from './privacyReport';

const STEPS = [
  'On the iPhone open Settings > Privacy & Security > App Privacy Report and turn it on. Use your phone for a day or more.',
  'Tap Save App Activity at the bottom and save the file to Files.',
  'Tap Choose file below and pick it. It ends in .ndjson.',
];
const PRIVACY = 'The file is read on this phone. It is not uploaded and not saved: it is gone when you close the app.';

export function ReportScreen() {
  const t = useTheme();
  const { demo } = usePrefs();
  const { state, pick, loadSample, clear } = useReport();

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: t.colors.bg }} contentContainerStyle={styles.content}>
      {state.kind === 'ready' ? (
        <Results report={state.report} />
      ) : (
        <Intro />
      )}

      {state.kind === 'reading' && (
        <View style={styles.reading}>
          <ActivityIndicator color={t.colors.muted} />
          <Text style={{ color: t.colors.muted, fontSize: 15 }}>Reading the report…</Text>
        </View>
      )}
      {state.kind === 'error' && (
        <Text style={[styles.error, { color: t.colors.danger, fontFamily: t.design === 'console' ? t.fonts.mono : undefined }]}>{state.message}</Text>
      )}

      <View style={styles.btns}>
        <Button label={state.kind === 'ready' ? 'Choose another file' : 'Choose file'} primary onPress={() => void pick()} />
        {demo && state.kind !== 'ready' && <Button label="Try sample report" onPress={loadSample} />}
        {state.kind === 'ready' && <Button label="Clear" onPress={clear} />}
      </View>
      <Text style={[styles.small, { color: t.colors.muted }]}>{PRIVACY}</Text>
    </ScrollView>
  );
}

function Intro() {
  const t = useTheme();
  const c = t.colors;
  const mono = t.design === 'console' ? t.fonts.mono : undefined;
  return (
    <View style={styles.intro}>
      <Text style={[styles.h1, { color: c.text, fontFamily: t.fonts.display ?? mono }]}>
        {t.design === 'console' ? '> import app_privacy_report' : 'See which apps contact trackers'}
      </Text>
      <Text style={[styles.body, { color: c.muted }]}>
        iPhones can record which domains each app contacts. Import that record to see the tracking companies per app. This is the only data in Mycelium that names apps.
      </Text>
      {STEPS.map((s, i) => (
        <View key={i} style={styles.step}>
          <Text style={[styles.stepNum, { color: c.accent, fontFamily: mono ?? t.fonts.display }]}>{i + 1}</Text>
          <Text style={[styles.body, styles.stepText, { color: c.text }]}>{s}</Text>
        </View>
      ))}
      <Text style={[styles.small, { color: c.muted }]}>iPhone only. Android has no App Privacy Report; use live capture on the Overview.</Text>
    </View>
  );
}

function Results({ report }: { report: Report }) {
  const t = useTheme();
  const c = t.colors;
  const apps = byApp(report.contacts);
  const trackerApps = apps.filter((a) => a.trackerHits > 0);
  const quiet = apps.length - trackerApps.length;
  const { summary } = report;
  const mono = t.design === 'console';

  return (
    <>
      {report.demo ? (
        <View style={styles.badge}><DemoBadge /></View>
      ) : (
        <Text style={[styles.small, styles.source, { color: c.muted }]}>
          {`From ${report.fileName} · ${dateRange(report.contacts)} · ${report.contacts.length} lookups. App names come from this report.`}
        </Text>
      )}

      <Headline apps={trackerApps.length} allApps={apps.length} companies={summary.companies.length} trackerHits={summary.trackerRequests} total={summary.totalRequests} />

      <SectionHeader>Apps that contacted trackers</SectionHeader>
      {trackerApps.length === 0 ? (
        <Group><Row title="No known trackers in this report" /></Group>
      ) : (
        <Group>
          {trackerApps.map((a) => {
            const name = appName(a.app);
            return (
              <Row
                key={a.app}
                title={name ?? a.app}
                mono={!name || mono}
                subtitle={name ? `${a.app}\n${a.companies.join(', ')}` : a.companies.join(', ')}
                value={String(a.trackerHits)}
              />
            );
          })}
        </Group>
      )}
      {quiet > 0 && <Note>{`${quiet} other ${quiet === 1 ? 'app' : 'apps'} contacted no known trackers.`}</Note>}

      {summary.companies.length > 0 && (
        <>
          <SectionHeader>Companies</SectionHeader>
          <Group>
            {summary.companies.map((co) => (
              <Row
                key={co.company}
                title={co.company}
                mono={mono}
                subtitle={`${categoryLabel(co.category)} · ${co.apps.length} ${co.apps.length === 1 ? 'app' : 'apps'}`}
                value={String(co.hits)}
              />
            ))}
          </Group>
          <Note>Numbers are lookups. Well-known apps are named; others show their bundle ID.</Note>
        </>
      )}
    </>
  );
}

interface HeadlineProps { apps: number; allApps: number; companies: number; trackerHits: number; total: number }

function Headline({ apps, allApps, companies, trackerHits, total }: HeadlineProps) {
  const t = useTheme();
  const c = t.colors;

  if (t.design === 'report') {
    return (
      <View style={styles.block}>
        <Text style={[styles.sentence, { color: c.text, fontFamily: t.fonts.display }]}>
          <Text style={{ color: c.accent }}>{apps}</Text>
          {` of ${allApps} apps contacted `}
          <Text style={{ color: c.accent }}>{companies}</Text>
          {companies === 1 ? ' tracking company.' : ' tracking companies.'}
        </Text>
        <Text style={[styles.small, { color: c.muted }]}>{`${trackerHits} of ${total} lookups went to known trackers.`}</Text>
      </View>
    );
  }

  if (t.design === 'console') {
    const line = (k: string, v: string) => (
      <Text key={k} style={[styles.consoleLine, { color: c.muted, fontFamily: t.fonts.mono }]}>
        {k.padEnd(16, ' ')}<Text style={{ color: c.accent }}>{v}</Text>
      </Text>
    );
    return (
      <View style={[styles.block, styles.console, { backgroundColor: c.surface, borderColor: c.separator, borderRadius: t.radius }]}>
        {line('apps', `${apps}/${allApps}`)}
        {line('companies', String(companies))}
        {line('tracker_hits', `${trackerHits}/${total}`)}
      </View>
    );
  }

  return (
    <View style={styles.stats}>
      <Stat num={`${apps}`} label={`of ${allApps} apps contacted trackers`} />
      <Stat num={`${companies}`} label="tracking companies" />
    </View>
  );
}

function Stat({ num, label }: { num: string; label: string }) {
  const t = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: t.colors.surface, borderRadius: t.radius }]}>
      <Text style={[styles.statNum, { color: t.colors.text }]}>{num}</Text>
      <Text style={[styles.small, { color: t.colors.muted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40 },
  intro: { gap: 12, marginBottom: 8 },
  h1: { fontSize: 22, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
  step: { flexDirection: 'row', gap: 12 },
  stepNum: { fontSize: 17, fontWeight: '700', width: 16 },
  stepText: { flex: 1 },
  reading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  error: { fontSize: 15, lineHeight: 21, marginTop: 16 },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16, marginBottom: 12 },
  badge: { marginBottom: 14 },
  source: { marginBottom: 14 },
  block: { marginBottom: 22 },
  sentence: { fontSize: 26, lineHeight: 32, marginBottom: 8 },
  console: { padding: 12, borderWidth: StyleSheet.hairlineWidth, gap: 2 },
  consoleLine: { fontSize: 13 },
  stats: { flexDirection: 'row', gap: 10, marginBottom: 22 },
  stat: { flex: 1, paddingHorizontal: 14, paddingVertical: 12 },
  statNum: { fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
