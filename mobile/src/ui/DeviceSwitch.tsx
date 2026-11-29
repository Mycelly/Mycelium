// Laptop as a second device: Home switch [iPhone | Laptop], an "All devices" timeline, and the Settings setup card.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';

import { fetchContacts, isMyceliumConfig } from '../capture';
import { type Device, deviceConfig, deviceDohUrl, ensureLaptop, findLaptop, mergeTimeline, type TaggedContact } from '../capture/devices';
import { myceliumInstallUrl } from '../capture/server';
import { useTheme } from '../theme';
import { SPACE, TYPE } from '../theme/soft';
import { useDevices, useSwitchDevice } from './device';
import { usePrefs } from './prefs';
import { Card } from './soft/Card';
import { copyText, Segmented, useToast } from './soft/kit';
import { clock } from './soft/Live';
import { ListCard, ListRow, Pill, SoftButton } from './soft/parts';

const PHONE_LABEL = Platform.OS === 'android' ? 'Phone' : 'iPhone';
const TIMELINE_ROWS = 50;

const BROWSER_STEPS: { name: string; steps: string }[] = [
  { name: 'Chrome', steps: 'Settings › Privacy and security › Security › turn on Use secure DNS › Select DNS provider: Custom › paste the link.' },
  { name: 'Edge', steps: 'Settings › Privacy, search, and services › Security › turn on Use secure DNS › Choose a service provider › paste the link.' },
  { name: 'Brave', steps: 'Settings › Privacy and security › Security › turn on Use secure DNS › Custom › paste the link.' },
  { name: 'Firefox', steps: 'Settings › Privacy & Security › DNS over HTTPS › Max Protection › Choose provider: Custom › paste the link.' },
];

/** Home: whose lookups show. Only when This phone and a laptop are both set up, never for demo data. */
export function DeviceSwitch() {
  const prefs = usePrefs();
  const devices = useDevices();
  const switchTo = useSwitchDevice();
  const [all, setAll] = useState(false);
  const me = devices.find((d) => d.self);
  const laptop = findLaptop(devices);
  if (prefs.demo || !me || !laptop || (prefs.config && !isMyceliumConfig(prefs.config))) return null;
  const value = prefs.config?.profileId.trim() === laptop.id ? 'laptop' : 'phone';
  return (
    <View style={styles.gap}>
      <Segmented
        value={value}
        options={[{ id: 'phone', label: PHONE_LABEL }, { id: 'laptop', label: laptop.name }]}
        onChange={(v) => void switchTo(v === 'laptop' ? laptop.id : me.id)}
      />
      <SoftButton label={all ? 'Hide all devices' : 'All devices timeline'} icon="list.bullet" small onPress={() => setAll((v) => !v)} />
      {all ? <AllDevicesTimeline me={me} laptop={laptop} /> : null}
    </View>
  );
}

type Timeline = { kind: 'loading' } | { kind: 'ready'; rows: TaggedContact[]; failed: string[] };

/** Both devices' lookups of the last 24 hours in one list, each row tagged with its device. */
function AllDevicesTimeline({ me, laptop }: { me: Device; laptop: Device }) {
  const t = useTheme();
  const c = t.colors;
  const [tl, setTl] = useState<Timeline>({ kind: 'loading' });

  const load = useCallback(async () => {
    setTl({ kind: 'loading' });
    const parts = [{ id: me.id, name: PHONE_LABEL }, { id: laptop.id, name: laptop.name }];
    const results = await Promise.allSettled(
      parts.map(async (p) => {
        const config = await deviceConfig(p.id);
        if (!config) throw new Error('missing');
        return { device: p.name, contacts: await fetchContacts(config) };
      }),
    );
    const ok = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    const failed = parts.filter((_, i) => results[i].status === 'rejected').map((p) => p.name);
    setTl({ kind: 'ready', rows: mergeTimeline(ok, TIMELINE_ROWS), failed });
  }, [me.id, laptop.id, laptop.name]);

  useEffect(() => void load(), [load]);

  return (
    <Card index={0} style={styles.card}>
      <Text style={[TYPE.headline, { color: c.text }]}>All devices</Text>
      <Text style={[TYPE.footnote, { color: c.muted }]}>{`Newest ${TIMELINE_ROWS} lookups of the last 24 hours from ${PHONE_LABEL} and ${laptop.name}.`}</Text>
      {tl.kind === 'loading' ? (
        <ActivityIndicator color={c.muted} />
      ) : (
        <>
          {tl.failed.length > 0 ? <Text style={[TYPE.footnote, { color: c.danger }]}>{`Could not read ${tl.failed.join(' and ')}.`}</Text> : null}
          {tl.rows.length === 0 ? (
            <Text style={[TYPE.body, { color: c.muted }]}>No lookups yet.</Text>
          ) : (
            <ListCard>
              {tl.rows.map((r, i) => (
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
          <SoftButton label="Refresh" icon="arrow.clockwise" small onPress={() => void load()} />
        </>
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
