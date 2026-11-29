// Laptop as a second device: Home switch [iPhone | Laptop], an "All devices" timeline, and the Settings setup card.
import { useMemo, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';

import { isMyceliumConfig } from '../capture';
import { deviceDohUrl, ensureLaptop, findLaptop, LAPTOP } from '../capture/devices';
import { DEMO_LABEL } from '../mocks';
import { myceliumInstallUrl } from '../capture/server';
import { useTheme } from '../theme';
import { SPACE, TYPE } from '../theme/soft';
import { PHONE_LABEL, useChooseDevice, useDevices, useSelectedDevice } from './device';
import type { TaggedContact } from './deviceSelection';
import { useData } from './live';
import { usePrefs } from './prefs';
import { Card } from './soft/Card';
import { copyText, Segmented, useToast } from './soft/kit';
import { clock } from './soft/Live';
import { ListCard, ListRow, Pill, SoftButton } from './soft/parts';

const TIMELINE_ROWS = 50;

const BROWSER_STEPS: { name: string; steps: string }[] = [
  { name: 'Chrome', steps: 'Settings › Privacy and security › Security › turn on Use secure DNS › Select DNS provider: Custom › paste the link.' },
  { name: 'Edge', steps: 'Settings › Privacy, search, and services › Security › turn on Use secure DNS › Choose a service provider › paste the link.' },
  { name: 'Brave', steps: 'Settings › Privacy and security › Security › turn on Use secure DNS › Custom › paste the link.' },
  { name: 'Firefox', steps: 'Settings › Privacy & Security › DNS over HTTPS › Max Protection › Choose provider: Custom › paste the link.' },
];

/** Home: whose lookups show. Demo: always (demo phone + demo laptop). Live: when This phone and a laptop exist. */
export function DeviceSwitch() {
  const prefs = usePrefs();
  const { selected, me, laptop } = useSelectedDevice();
  const choose = useChooseDevice(me, laptop);
  const live = !prefs.demo && !!me && !!laptop && (!prefs.config || isMyceliumConfig(prefs.config));
  if (!prefs.demo && !live) return null;
  return (
    <View style={styles.gap}>
      <Segmented
        value={selected.view}
        options={[{ id: 'phone', label: PHONE_LABEL }, { id: 'laptop', label: laptop?.name ?? LAPTOP }, { id: 'all', label: 'All devices' }]}
        onChange={choose}
      />
      {selected.view === 'all' ? <AllDevicesTimeline /> : null}
    </View>
  );
}

/** "All devices": Home's merged data as one list, each row tagged with its device. */
function AllDevicesTimeline() {
  const t = useTheme();
  const c = t.colors;
  const { state } = useData();
  if (state.kind !== 'ready') return null;
  const rows = (state.contacts as Partial<TaggedContact>[]).filter((r): r is TaggedContact => typeof r.device === 'string').slice(0, TIMELINE_ROWS);
  return (
    <Card index={0} style={styles.card}>
      <Text style={[TYPE.headline, { color: c.text }]} accessibilityRole="header">All devices</Text>
      <Text style={[TYPE.footnote, { color: state.demo ? c.demoText : c.muted }]}>
        {state.demo ? `${DEMO_LABEL}. Newest lookups of both demo devices.` : `Newest ${TIMELINE_ROWS} lookups of the last 24 hours. Pick one device to block.`}
      </Text>
      {rows.length === 0 ? (
        <Text style={[TYPE.body, { color: c.muted }]}>No lookups yet.</Text>
      ) : (
        <ListCard>
          {rows.map((r, i) => (
            <ListRow
              key={`${r.device}|${r.timestamp}|${r.domain}|${i}`}
              title={r.domain}
              subtitle={`${clock(r.timestamp)}${r.company ? ` · ${r.company}` : ''}`}
              icon={r.device === PHONE_LABEL ? 'iphone' : 'laptopcomputer'}
              glyph="▯"
              right={<Pill label={r.device} dot={false} />}
            />
          ))}
        </ListCard>
      )}
    </Card>
  );
}

/** Settings › Devices: add the laptop, then its DoH link + Copy + browser steps (Mac: profile). */
export function LaptopSetup() {
  const t = useTheme();
  const c = t.colors;
  const laptop = findLaptop(useDevices());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useToast();
  const check = useMemo(() => `laptop-check-${Math.random().toString(36).slice(2, 8)}.example.com`, []);

  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      await ensureLaptop();
      setOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add the laptop.');
    } finally {
      setBusy(false);
    }
  };
  const copy = async (text: string, what: string) => {
    try {
      await copyText(text);
      setCopied(`${what} copied`);
    } catch {
      setCopied('Could not copy. Select the link and copy it.');
    }
  };

  if (!laptop || !open) {
    return (
      <View style={styles.gap}>
        {busy ? <ActivityIndicator color={c.muted} /> : (
          <SoftButton label={laptop ? `Set up ${laptop.name}` : 'Add laptop'} icon="laptopcomputer" small onPress={() => (laptop ? setOpen(true) : void add())} />
        )}
        {error ? <Text style={[TYPE.footnote, { color: c.danger }]}>{error}</Text> : null}
      </View>
    );
  }

  const doh = deviceDohUrl(laptop.id);
  const profile = myceliumInstallUrl(laptop.id);
  return (
    <Card index={1} style={styles.card}>
      <Text style={[TYPE.headline, { color: c.text }]}>{`Set up ${laptop.name}`}</Text>
      <Text style={[TYPE.body, { color: c.muted }]}>Put this secure DNS link in the laptop's browser. Then pick the laptop on Home.</Text>
      <Text selectable style={[styles.link, { color: c.text, backgroundColor: c.track }]}>{doh}</Text>
      <SoftButton label="Copy link" icon="doc.on.doc" small onPress={() => void copy(doh, 'Link')} />
      {BROWSER_STEPS.map((b) => (
        <View key={b.name} style={styles.step}>
          <Text style={[TYPE.headline, { color: c.text }]}>{b.name}</Text>
          <Text style={[TYPE.footnote, { color: c.muted }]}>{b.steps}</Text>
        </View>
      ))}
      <View style={styles.step}>
        <Text style={[TYPE.headline, { color: c.text }]}>Check it</Text>
        <Text style={[TYPE.footnote, { color: c.muted }]}>Open this made-up name in the laptop's browser (the page will not load). Then on Home pick the laptop: it shows there, not under the phone.</Text>
        <Text selectable style={[styles.link, { color: c.text, backgroundColor: c.track }]}>{check}</Text>
      </View>
      <View style={styles.step}>
        <Text style={[TYPE.headline, { color: c.text }]}>Mac (all apps)</Text>
        <Text style={[TYPE.footnote, { color: c.muted }]}>Open this page on the Mac, click Download profile, then System Settings › General › Device Management › Install. Not tested yet.</Text>
        <Text selectable style={[styles.link, { color: c.text, backgroundColor: c.track }]}>{profile}</Text>
        <SoftButton label="Copy profile page" icon="doc.on.doc" small onPress={() => void copy(profile, 'Profile page')} />
      </View>
      {copied ? <Text style={[TYPE.footnote, { color: c.accent }]}>{copied}</Text> : null}
      <Text style={[TYPE.footnote, { color: c.muted }]}>
        A browser setting sends only that browser's lookups. The Mycelium server and Cloudflare receive the laptop's lookups, like This phone's. The secret stays on this phone.
      </Text>
      <SoftButton label="Done" small onPress={() => setOpen(false)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: SPACE.s },
  card: { gap: SPACE.s + 4, padding: SPACE.l },
  step: { gap: 2 },
  link: { fontSize: 13, fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), padding: SPACE.s, borderRadius: 8 },
});
