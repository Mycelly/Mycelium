import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../theme/Text';

import { APP_CHECK_NOTICE, type AppCheckResult, runAppCheck } from '../capture/appCheck';
import { deleteAppCheck, loadAppChecks, saveAppCheck } from '../capture/appCheckStore';
import { useTheme } from '../theme';
import { usePrefs } from './prefs';
import { Card } from './soft/Card';
import { ListCard, ListRow, Pill, SectionHeader, SoftButton } from './soft/parts';
import { SoftPushedScreen } from './soft/Screen';

type Phase =
  | { kind: 'idle' }
  | { kind: 'running'; app: string; startedAt: string }
  | { kind: 'reading'; app: string; startedAt: string; endedAt: string }
  | { kind: 'error'; app: string; startedAt: string; endedAt: string; message: string }
  | { kind: 'result'; result: AppCheckResult };

const S = { s: 8, m: 16, l: 24 };
const errText = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Could not read the lookups. Try again.');
const duration = (from: string, to: string) => {
  const sec = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));
  return sec < 60 ? `${sec} s` : `${Math.floor(sec / 60)} min ${sec % 60} s`;
};
const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const n = (v: number, one: string, many: string) => `${v} ${v === 1 ? one : many}`;

/** Start, use one app, Stop: the tracker companies looked up in that time. A time window, not proof of which app. */
export function AppCheckScreen() {
  const t = useTheme();
  const c = t.colors;
  const { config, demo } = usePrefs();
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [app, setApp] = useState('');
  const [history, setHistory] = useState<AppCheckResult[]>([]);
  const [now, setNow] = useState(Date.now());

  useEffect(() => void loadAppChecks().then(setHistory), []);
  useEffect(() => {
    if (phase.kind !== 'running') return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [phase.kind]);

  const read = useCallback(
    async (name: string, startedAt: string, endedAt: string) => {
      if (!config) return;
      setPhase({ kind: 'reading', app: name, startedAt, endedAt });
      try {
        const result = await runAppCheck(config, name, startedAt, endedAt);
        setHistory(await saveAppCheck(result));
        setPhase({ kind: 'result', result });
      } catch (e) {
        setPhase({ kind: 'error', app: name, startedAt, endedAt, message: errText(e) });
      }
    },
    [config],
  );

  function remove(r: AppCheckResult) {
    Alert.alert(`Delete the check of ${r.app}?`, 'It is only saved on this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteAppCheck(r.id).then((l) => { setHistory(l); setPhase({ kind: 'idle' }); }) },
    ]);
  }

  if (demo || !config) {
    return (
      <SoftPushedScreen>
        <Card index={0} style={styles.card}>
          <Text style={[styles.title, { color: c.text }]}>Check one app</Text>
          <Text style={[styles.body, { color: c.muted }]}>
            {demo ? 'App check needs real lookups. Turn off demo data in Settings first.' : 'App check needs monitoring on this phone. Start monitoring first.'}
          </Text>
          {!demo && <SoftButton label="Start monitoring" icon="play.fill" primary onPress={() => router.push('/setup')} />}
        </Card>
      </SoftPushedScreen>
    );
  }

  if (phase.kind === 'running') {
    return (
      <SoftPushedScreen>
        <Card index={0} style={styles.card}>
          <Text style={[styles.label, { color: c.muted }]}>{`Checking ${phase.app}`}</Text>
          <Text style={[styles.timer, { color: c.text }]} accessibilityRole="timer">{duration(phase.startedAt, new Date(now).toISOString())}</Text>
          <Step n={1} text={`Open ${phase.app} now and use it as usual for a minute or two.`} />
          <Step n={2} text="Come back to Mycelium and tap Stop." />
          <SoftButton label="Stop" icon="stop.fill" primary onPress={() => void read(phase.app, phase.startedAt, new Date().toISOString())} />
          <TextLink label="Cancel" onPress={() => setPhase({ kind: 'idle' })} />
        </Card>
        <Text style={[styles.small, { color: c.muted }]}>Use only this app until you stop, so fewer other lookups are mixed in.</Text>
      </SoftPushedScreen>
    );
  }

  if (phase.kind === 'reading') {
    return (
      <SoftPushedScreen>
        <Card index={0} style={[styles.card, styles.center]}>
          <ActivityIndicator color={c.muted} />
          <Text style={[styles.body, { color: c.muted }]}>Reading the lookups…</Text>
        </Card>
      </SoftPushedScreen>
    );
  }

  if (phase.kind === 'error') {
    return (
      <SoftPushedScreen>
        <Card index={0} style={styles.card}>
          <Text style={[styles.body, { color: c.danger }]}>{phase.message}</Text>
          <SoftButton label="Try again" primary onPress={() => void read(phase.app, phase.startedAt, phase.endedAt)} />
          <TextLink label="Back" onPress={() => setPhase({ kind: 'idle' })} />
        </Card>
      </SoftPushedScreen>
    );
  }

  if (phase.kind === 'result') {
    const r = phase.result;
    return (
      <SoftPushedScreen>
        <Card index={0} style={styles.card}>
          <Text style={[styles.label, { color: c.muted }]}>{`${r.app} · ${duration(r.startedAt, r.endedAt)} · ${when(r.startedAt)}`}</Text>
          <Text style={[styles.big, { color: c.text }]}>{r.freshCompanies}</Text>
          <Text style={[styles.body, { color: c.muted }]}>
            {`${r.freshCompanies === 1 ? 'tracker company' : 'tracker companies'} not seen before you started · ${n(r.trackerLookups, 'tracker lookup', 'tracker lookups')} of ${r.lookups}${r.refused ? ` · ${r.refused} refused` : ''}`}
          </Text>
        </Card>

        <SectionHeader title={r.companies.length ? `Companies · ${r.companies.length}` : 'Companies'} />
        {r.companies.length === 0 ? (
          <Card index={1}>
            <Text style={[styles.body, { color: c.muted }]}>No tracker lookups in this time. Lookups can arrive a few seconds late; if you stopped right away, check again for longer.</Text>
          </Card>
        ) : (
          <ListCard index={1}>
            {r.companies.map((co) => (
              <ListRow
                key={co.company}
                title={co.company}
                subtitle={`${n(co.hits, 'lookup', 'lookups')}${co.refused ? ` · ${co.refused} refused` : ''} · ${co.domains.map((d) => d.domain).join(', ')}`}
                tone={co.fresh ? 'danger' : 'neutral'}
                right={co.fresh ? null : <Pill label="Seen before" tone="neutral" dot={false} />}
                chevron
                onPress={() => router.push({ pathname: '/company/[name]', params: { name: co.company } })}
              />
            ))}
          </ListCard>
        )}

        <Text style={[styles.small, { color: c.muted }]}>{APP_CHECK_NOTICE}</Text>
        <SoftButton label="Check another app" primary onPress={() => setPhase({ kind: 'idle' })} />
        <TextLink label="Delete this check" danger onPress={() => remove(r)} />
      </SoftPushedScreen>
    );
  }

  return (
    <SoftPushedScreen>
      <Card index={0} style={styles.card}>
        <Text style={[styles.title, { color: c.text }]}>Check one app</Text>
        <Text style={[styles.body, { color: c.muted }]}>Tap Start, use one app for a minute, come back and tap Stop. You see the tracker companies looked up in that time.</Text>
        <TextInput
          value={app}
          onChangeText={setApp}
          placeholder="App name, like TikTok"
          placeholderTextColor={c.faint}
          autoCorrect={false}
          maxLength={40}
          returnKeyType="done"
          style={[styles.input, { color: c.text, backgroundColor: c.bg, borderColor: c.separator }]}
          accessibilityLabel="Name of the app to check"
        />
        <SoftButton label="Start" icon="play.fill" primary onPress={() => setPhase({ kind: 'running', app: app.trim() || 'App', startedAt: new Date().toISOString() })} />
      </Card>
      <Text style={[styles.small, { color: c.muted }]}>{APP_CHECK_NOTICE}</Text>

      {history.length > 0 && (
        <>
          <SectionHeader title="Earlier checks" />
          <ListCard index={1}>
            {history.map((r) => (
              <ListRow
                key={r.id}
                title={r.app}
                subtitle={`${when(r.startedAt)} · ${duration(r.startedAt, r.endedAt)} · ${n(r.freshCompanies, 'new company', 'new companies')} · ${n(r.trackerLookups, 'tracker lookup', 'tracker lookups')}`}
                chevron
                onPress={() => setPhase({ kind: 'result', result: r })}
              />
            ))}
          </ListCard>
          <Text style={[styles.small, { color: c.muted }]}>Saved only on this phone, the last 20 checks.</Text>
        </>
      )}
    </SoftPushedScreen>
  );
}

function Step({ n: num, text }: { n: number; text: string }) {
  const t = useTheme();
  return (
    <View style={styles.step}>
      <Text style={[styles.stepNum, { color: t.colors.accent }]}>{num}</Text>
      <Text style={[styles.body, { color: t.colors.text, flex: 1 }]}>{text}</Text>
    </View>
  );
}

function TextLink({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  const c = useTheme().colors;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={S.s} style={styles.link}>
      <Text style={[styles.linkText, { color: danger ? c.danger : c.accent }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: S.m },
  center: { alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  label: { fontSize: 15, fontWeight: '500' },
  timer: { fontSize: 48, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -1 },
  big: { fontSize: 56, fontWeight: '700', letterSpacing: -1.5 },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
  step: { flexDirection: 'row', gap: S.s, alignItems: 'flex-start' },
  stepNum: { fontSize: 15, fontWeight: '700', width: 16 },
  input: { fontSize: 15, paddingHorizontal: S.m, paddingVertical: S.s, minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderRadius: S.m },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontSize: 15, fontWeight: '500' },
});
