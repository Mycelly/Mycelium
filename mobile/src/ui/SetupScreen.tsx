import { router } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { captureNotice, fetchContacts, isMyceliumConfig, MYCELIUM_SERVER, myceliumProfileUrl } from '../capture';
import { addDevice, type Device, ensureThisDevice, listDevices, onDevicesChanged, removeDevice, resetThisDevice, deviceConfig, shareDeviceProfile } from '../capture/devices';
import { useTheme } from '../theme';
import type { CaptureConfig } from '../types';
import { Button } from './common';
import { usePrefs } from './prefs';

type Check = { kind: 'idle' } | { kind: 'busy' } | { kind: 'error'; message: string } | { kind: 'ok'; lookups: number };
type Wait = { since: number; config: CaptureConfig; deviceId: string };

const POLL_MS = 5_000;
const HINT_AFTER_MS = 30_000;
const open = (url: string) => void Linking.openURL(url);
const errText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const short = (id: string) => id.slice(0, 4);

export function SetupScreen() {
  const t = useTheme();
  const c = t.colors;
  const prefs = usePrefs();
  const ios = Platform.OS === 'ios';
  const [useNextDns, setUseNextDns] = useState(!ios || (!!prefs.config && !isMyceliumConfig(prefs.config)));

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={ios ? 'padding' : undefined}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ backgroundColor: c.bg }} contentContainerStyle={styles.content}>
        {!MYCELIUM_SERVER ? (
          <Text style={[styles.body, { color: c.danger }]}>The Mycelium server is not set up in this version of the app. Use NextDNS for now.</Text>
        ) : ios ? (
          <ThisPhone />
        ) : (
          <Text style={[styles.body, { color: c.muted }]}>
            Android's Private DNS setting only accepts DNS-over-TLS servers, and the Mycelium server speaks DNS-over-HTTPS. Use NextDNS for this phone. You can still add an iPhone, iPad or Mac below.
          </Text>
        )}

        {!!MYCELIUM_SERVER && <OtherDevices />}

        <View style={[styles.step, { borderTopColor: c.separator }]}>
          {ios && (
            <Pressable accessibilityRole="button" onPress={() => setUseNextDns((v) => !v)}>
              <Text style={[styles.body, { color: c.accent }]}>{useNextDns ? 'Hide NextDNS' : 'Use NextDNS instead'}</Text>
            </Pressable>
          )}
          {useNextDns && <NextDnsSteps />}
        </View>

        {!!MYCELIUM_SERVER && <Text style={[styles.small, { color: c.muted, fontFamily: t.design === 'console' ? t.fonts.mono : undefined }]}>{captureNotice('mycelium')}</Text>}
        <Text style={[styles.small, styles.gap, { color: c.faint }]}>You can change or remove this later in Settings.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** One button: create ID if needed, open the profile, wait for lookups, open Live. */
function ThisPhone() {
  const t = useTheme();
  const c = t.colors;
  const prefs = usePrefs();
  const [wait, setWait] = useState<Wait | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [activeSince, setActiveSince] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [me, setMe] = useState<Device | null>(null);
  const checking = useRef(false);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const loadMe = useCallback(async () => setMe((await listDevices()).find((d) => d.self) ?? null), []);
  useEffect(() => {
    void loadMe();
    return onDevicesChanged(() => void loadMe());
  }, [loadMe]);

  const monitoringThisPhone = !!me && prefs.config?.profileId === me.id;

  async function start() {
    setBusy(true);
    setError(undefined);
    try {
      const { device, config } = await ensureThisDevice();
      setWait({ since: Date.now() - 5_000, config, deviceId: device.id });
      setActiveSince(Date.now());
      await Linking.openURL(myceliumProfileUrl(device.id));
    } catch (e) {
      setError(errText(e, 'Could not start. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!wait) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      if (checking.current) return;
      checking.current = true;
      clearTimeout(timer);
      try {
        const got = await fetchContacts(wait.config, new Date(wait.since).toISOString());
        if (stopped) return;
        if (got.length > 0) {
          await prefsRef.current.saveConfig(wait.config);
          prefsRef.current.setDemo(false);
          setWait(null);
          router.replace('/live');
          return;
        }
        setError(undefined);
      } catch (e) {
        if (!stopped) setError(errText(e, 'Could not check for lookups.'));
      } finally {
        checking.current = false;
      }
      if (!stopped) timer = setTimeout(() => void check(), POLL_MS);
    };
    void check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      setActiveSince(Date.now());
      void check();
    });
    const tick = setInterval(() => setNow(Date.now()), 1_000);
    return () => {
      stopped = true;
      clearTimeout(timer);
      sub.remove();
      clearInterval(tick);
    };
  }, [wait]);

  function reset() {
    Alert.alert(
      "Reset this phone's ID?",
      'The secret is deleted from this phone and the lookups saved under the old ID can no longer be read. Remove the old profile in Settings > General > VPN & Device Management, then tap Start monitoring again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () =>
            void (async () => {
              setWait(null);
              await resetThisDevice();
              if (prefs.config && isMyceliumConfig(prefs.config)) await prefs.clearConfig();
            })(),
        },
      ],
    );
  }

  const showHint = !!wait && now - activeSince >= HINT_AFTER_MS;

  return (
    <View>
      <Text style={[styles.title, { color: c.text, fontFamily: t.design === 'console' ? t.fonts.mono : t.fonts.display }]}>This iPhone</Text>
      {wait ? (
        <>
          <Text style={[styles.body, { color: c.muted }]}>Almost done:</Text>
          <Text style={[styles.body, { color: c.text }]}>{`1  In Safari, tap Allow.\n2  Open Settings, tap Profile Downloaded, then Install.\n3  Come back here.`}</Text>
          <Text style={[styles.body, styles.gap, { color: c.muted }]}>Live opens by itself when the first lookups arrive.</Text>
          {showHint && (
            <Text style={[styles.body, styles.gap, { color: c.text }]}>
              {`Nothing yet. If another DNS profile is installed (like NextDNS), open Settings > General > VPN & Device Management > DNS and choose Mycelium DNS · ${short(wait.deviceId)}. Then use any app for a moment.`}
            </Text>
          )}
          <View style={styles.btns}>
            <Button label="Open profile again" onPress={() => open(myceliumProfileUrl(wait.deviceId))} />
            <Button label="Stop" onPress={() => setWait(null)} />
          </View>
        </>
      ) : monitoringThisPhone ? (
        <>
          <Text style={[styles.body, { color: c.muted }]}>{`Monitoring is on. Profile: Mycelium DNS · ${short(me!.id)}.`}</Text>
          <View style={styles.btns}>
            <Button label="Open Live" primary onPress={() => router.replace('/live')} />
            <Button label="Install profile again" onPress={() => void start()} />
          </View>
        </>
      ) : (
        <>
          <Text style={[styles.body, { color: c.muted }]}>Installs a DNS profile so Mycelium can show which trackers this iPhone contacts. No account needed.</Text>
          <View style={styles.btns}>
            <Button label={busy ? 'Starting…' : 'Start monitoring'} primary onPress={() => !busy && void start()} />
          </View>
        </>
      )}
      {error && <Text style={[styles.body, styles.gap, { color: c.danger }]}>{error}</Text>}
      {me && !wait && (
        <Pressable accessibilityRole="button" onPress={reset} style={styles.gap}>
          <Text style={[styles.small, { color: c.danger, marginTop: 0 }]}>{`Reset this phone's ID (${short(me.id)}…)`}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** Other devices with their own profile and own list. Only the profile link is shared. */
function OtherDevices() {
  const t = useTheme();
  const c = t.colors;
  const prefs = usePrefs();
  const [list, setList] = useState<Device[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const load = useCallback(async () => setList(await listDevices()), []);
  useEffect(() => {
    void load();
    return onDevicesChanged(() => void load());
  }, [load]);

  async function add() {
    setBusy(true);
    setError(undefined);
    try {
      const d = await addDevice(name);
      setName('');
      await shareDeviceProfile(d);
    } catch (e) {
      setError(errText(e, 'Could not add the device.'));
    } finally {
      setBusy(false);
    }
  }

  async function view(d: Device) {
    const cfg = await deviceConfig(d.id);
    if (!cfg) return;
    await prefs.saveConfig(cfg);
    prefs.setDemo(false);
    router.dismissTo('/');
  }

  function remove(d: Device) {
    Alert.alert(`Remove ${d.name}?`, `Its secret is deleted from this phone. Also remove the profile "Mycelium DNS · ${short(d.id)}" on that device, or it keeps sending lookups.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () =>
          void (async () => {
            if (prefs.config?.profileId === d.id) await prefs.clearConfig();
            await removeDevice(d.id);
          })(),
      },
    ]);
  }

  const input = [styles.input, { color: c.text, backgroundColor: c.surface, borderColor: c.separator, borderRadius: t.radius }];
  const others = list.filter((d) => !d.self);

  return (
    <View style={[styles.step, { borderTopColor: c.separator }]}>
      <Text style={[styles.title, { color: c.text, fontFamily: t.design === 'console' ? t.fonts.mono : t.fonts.display }]}>Other devices</Text>
      <Text style={[styles.body, { color: c.muted }]}>
        A device with its own profile gets its own list. Devices on this iPhone's hotspot without their own profile are mixed into this iPhone's list and can't be separated.
      </Text>

      {list.map((d) => (
        <View key={d.id} style={[styles.device, { borderColor: c.separator, borderRadius: t.radius, backgroundColor: c.surface }]}>
          <Text style={[styles.body, { color: c.text, fontWeight: '600' }]}>
            {d.name}
            <Text style={{ color: c.muted, fontWeight: '400' }}>{`  · ${short(d.id)}${prefs.config?.profileId === d.id ? ' · showing' : ''}`}</Text>
          </Text>
          <View style={styles.btns}>
            {prefs.config?.profileId !== d.id && <Button label="View" onPress={() => void view(d)} />}
            {!d.self && <Button label="Share link" onPress={() => void shareDeviceProfile(d).catch(() => undefined)} />}
            {!d.self && <Button label="Remove" onPress={() => remove(d)} />}
          </View>
        </View>
      ))}

      <Text style={[styles.label, { color: c.text }]}>Add a device</Text>
      <TextInput value={name} onChangeText={setName} placeholder="Name, like MacBook" placeholderTextColor={c.faint} autoCorrect={false} style={input} maxLength={40} />
      <View style={styles.btns}>
        <Button label={busy ? 'Adding…' : 'Add and share link'} primary onPress={() => !busy && name.trim() && void add()} />
      </View>
      {error && <Text style={[styles.body, { color: c.danger }]}>{error}</Text>}

      {others.length > 0 && (
        <>
          <Text style={[styles.body, styles.gap, { color: c.muted }]}>
            {'iPhone or iPad: open the link in Safari, tap Allow, then Settings > Profile Downloaded > Install.\n\nMac (not tested yet): open the link in Safari and open the downloaded file. Then System Settings > General > Device Management, double-click the profile under Downloaded and click Install. To remove it, select it there and click Remove.'}
          </Text>
          <Text style={[styles.small, { color: c.muted }]}>Only the link is shared. The secret that reads a device's lookups stays on this phone. "View" shows that device's lookups in this app.</Text>
        </>
      )}
    </View>
  );
}

function NextDnsSteps() {
  const t = useTheme();
  const c = t.colors;
  const prefs = usePrefs();
  const ios = Platform.OS === 'ios';
  const savedNext = prefs.config && !isMyceliumConfig(prefs.config) ? prefs.config : null;
  const [profileId, setProfileId] = useState(savedNext?.profileId ?? '');
  const [apiKey, setApiKey] = useState('');
  const [check, setCheck] = useState<Check>({ kind: 'idle' });
  const id = profileId.trim();
  const key = apiKey.trim() || savedNext?.apiKey || '';
  const canTest = id.length > 0 && key.length > 0 && check.kind !== 'busy';
  const input = [styles.input, { color: c.text, backgroundColor: c.surface, borderColor: c.separator, borderRadius: t.radius, fontFamily: t.fonts.mono }];

  async function saveAndTest() {
    if (!canTest) return;
    const config = { profileId: id, apiKey: key };
    setApiKey('');
    setCheck({ kind: 'busy' });
    try {
      const got = await fetchContacts(config, new Date(Date.now() - 10 * 60_000).toISOString());
      await prefs.saveConfig(config);
      prefs.setDemo(false);
      setCheck({ kind: 'ok', lookups: got.length });
    } catch (e) {
      setCheck({ kind: 'error', message: errText(e, 'Could not save. Try again.') });
    }
  }

  return (
    <>
      <Step n={1} title="Make a free NextDNS account">
        <Text style={[styles.body, { color: c.muted }]}>On the Setup page, copy your ID. It is 6 letters and numbers, like abc123.</Text>
        <Button label="Open my.nextdns.io" onPress={() => open('https://my.nextdns.io/signup')} />
      </Step>

      <Step n={2} title="Turn it on for this phone">
        {ios ? (
          <Text style={[styles.body, { color: c.muted }]}>
            Open apple.nextdns.io in Safari, enter your ID and download the profile. Then open Settings, tap Profile Downloaded and install it.
          </Text>
        ) : (
          <Text style={[styles.body, { color: c.muted }]}>
            {`Open Settings > Network & internet > Private DNS, choose "Private DNS provider hostname" and enter ${id || '<your ID>'}.dns.nextdns.io`}
          </Text>
        )}
        {ios && <Button label="Open apple.nextdns.io" onPress={() => open('https://apple.nextdns.io')} />}
      </Step>

      <Step n={3} title="Copy your API key">
        <Text style={[styles.body, { color: c.muted }]}>On the Account page, scroll to API and copy the key.</Text>
        <Button label="Open account page" onPress={() => open('https://my.nextdns.io/account')} />
      </Step>

      <Step n={4} title="Paste both here">
        <Text style={[styles.label, { color: c.text }]}>Profile ID</Text>
        <TextInput value={profileId} onChangeText={setProfileId} placeholder="abc123" placeholderTextColor={c.faint} autoCapitalize="none" autoCorrect={false} style={input} />
        <Text style={[styles.label, { color: c.text }]}>API key</Text>
        <TextInput
          value={apiKey}
          onChangeText={setApiKey}
          placeholder={savedNext ? 'Saved. Paste to replace' : 'Paste your key'}
          placeholderTextColor={c.faint}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          textContentType="password"
          style={input}
        />
        <View style={styles.btns}>
          <Button label={check.kind === 'busy' ? 'Checking…' : 'Save and test'} primary onPress={() => void saveAndTest()} />
        </View>
        <Text style={[styles.body, { color: c.muted }]}>The key stays on this phone, in the secure store.</Text>
        <Result check={check} />
      </Step>
      <Text style={[styles.small, { color: c.muted }]}>{captureNotice('nextdns')}</Text>
    </>
  );
}

function Result({ check }: { check: Check }) {
  const t = useTheme();
  const c = t.colors;
  if (check.kind === 'error') return <Text style={[styles.body, { color: c.danger }]}>{check.message}</Text>;
  if (check.kind !== 'ok') return null;
  return (
    <View style={styles.result}>
      <Text style={[styles.body, { color: c.text }]}>
        {check.lookups > 0
          ? `Connected. NextDNS saw ${check.lookups} lookups from the last 10 minutes. Demo mode is now off.`
          : 'Connected, but no lookups from the last 10 minutes yet. Check step 2, use the phone for a minute, then open Live. Demo mode is now off.'}
      </Text>
      <View style={styles.btns}>
        <Button label="Open Live" primary onPress={() => router.replace('/live')} />
        <Button label="Overview" onPress={() => router.dismissTo('/')} />
      </View>
    </View>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  const t = useTheme();
  const c = t.colors;
  const font = t.design === 'console' ? t.fonts.mono : t.fonts.display;
  return (
    <View style={[styles.step, { borderTopColor: c.separator }]}>
      <Text style={[styles.stepTitle, { color: c.text, fontFamily: font, fontWeight: t.design === 'report' ? '400' : '700' }]}>
        <Text style={{ color: c.accent }}>{`${n}  `}</Text>
        {title}
      </Text>
      <View style={styles.stepBody}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40 },
  title: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18, marginTop: 20 },
  gap: { marginTop: 12 },
  step: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 18, paddingTop: 14 },
  stepTitle: { fontSize: 18, marginBottom: 8 },
  stepBody: { gap: 10, alignItems: 'flex-start' },
  label: { fontSize: 13, marginTop: 14 },
  input: { alignSelf: 'stretch', fontSize: 15, paddingHorizontal: 12, paddingVertical: 10, borderWidth: StyleSheet.hairlineWidth, marginTop: 6 },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  device: { borderWidth: StyleSheet.hairlineWidth, padding: 12, marginTop: 10 },
  result: { gap: 10, alignSelf: 'stretch' },
});
