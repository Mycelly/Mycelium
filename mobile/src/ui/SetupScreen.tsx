import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { captureNotice, createMyceliumSecret, fetchContacts, isMyceliumConfig, MYCELIUM_SERVER, myceliumProfileUrl } from '../capture';
import { useTheme } from '../theme';
import type { CaptureConfig } from '../types';
import { Button } from './common';
import { usePrefs } from './prefs';

type Check = { kind: 'idle' } | { kind: 'busy' } | { kind: 'error'; message: string } | { kind: 'ok'; lookups: number };
type Mode = 'mycelium' | 'nextdns';
type Own = { id: string; secret: string };

// Kept apart from the active config, so trying NextDNS never loses the Mycelium secret.
const OWN = { id: 'myceliumId', secret: 'myceliumSecret' };

const open = (url: string) => void Linking.openURL(url);
const errText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export function SetupScreen() {
  const t = useTheme();
  const c = t.colors;
  const prefs = usePrefs();
  const ios = Platform.OS === 'ios';
  const saved = prefs.config;
  const [mode, setMode] = useState<Mode>(saved ? (isMyceliumConfig(saved) ? 'mycelium' : 'nextdns') : ios ? 'mycelium' : 'nextdns');
  const [own, setOwn] = useState<Own | null>(null);
  const [check, setCheck] = useState<Check>({ kind: 'idle' });

  useEffect(() => {
    void (async () => {
      const [id, secret] = await Promise.all([SecureStore.getItemAsync(OWN.id), SecureStore.getItemAsync(OWN.secret)]);
      if (id && secret) setOwn({ id, secret });
      else if (saved && isMyceliumConfig(saved)) setOwn({ id: saved.profileId, secret: saved.apiKey });
    })();
  }, [saved]);

  async function saveAndTest(config: CaptureConfig) {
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

  const pick = (m: Mode) => {
    setMode(m);
    setCheck({ kind: 'idle' });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={ios ? 'padding' : undefined}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ backgroundColor: c.bg }} contentContainerStyle={styles.content}>
        <Text style={[styles.body, { color: c.muted }]}>Choose where your phone sends its domain lookups so Mycelium can show them.</Text>
        <View style={styles.btns}>
          <Choice label="Mycelium server" note={ios ? 'Recommended on iPhone' : 'iPhone only'} on={mode === 'mycelium'} onPress={() => pick('mycelium')} />
          <Choice label="NextDNS" note={ios ? 'Fallback' : 'Use this on Android'} on={mode === 'nextdns'} onPress={() => pick('nextdns')} />
        </View>

        {mode === 'mycelium' ? (
          <MyceliumSteps own={own} setOwn={setOwn} check={check} setCheck={setCheck} onTest={(o) => void saveAndTest({ profileId: o.id, apiKey: o.secret })} />
        ) : (
          <NextDnsSteps check={check} onTest={(cfg) => void saveAndTest(cfg)} />
        )}

        <Result check={check} mode={mode} />
        <Text style={[styles.small, { color: c.muted, fontFamily: t.design === 'console' ? t.fonts.mono : undefined }]}>{captureNotice(mode)}</Text>
        <Text style={[styles.small, styles.gap, { color: c.faint }]}>You can change or remove this later in Settings.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function MyceliumSteps({ own, setOwn, check, setCheck, onTest }: { own: Own | null; setOwn: (o: Own | null) => void; check: Check; setCheck: (c: Check) => void; onTest: (o: Own) => void }) {
  const t = useTheme();
  const c = t.colors;
  const prefs = usePrefs();
  const ios = Platform.OS === 'ios';
  const busy = check.kind === 'busy';

  if (!MYCELIUM_SERVER) return <Text style={[styles.body, styles.gap, { color: c.danger }]}>The Mycelium server is not set up in this version of the app. Use NextDNS for now.</Text>;
  if (!ios)
    return (
      <Text style={[styles.body, styles.gap, { color: c.muted }]}>
        Android's Private DNS setting only accepts DNS-over-TLS servers, and the Mycelium server speaks DNS-over-HTTPS. Use NextDNS on Android.
      </Text>
    );

  async function create() {
    if (own) return; // Never replace a saved secret here. Reset does that.
    setCheck({ kind: 'busy' });
    try {
      const o = await createMyceliumSecret();
      await SecureStore.setItemAsync(OWN.secret, o.secret);
      await SecureStore.setItemAsync(OWN.id, o.id);
      setOwn(o);
      setCheck({ kind: 'idle' });
    } catch (e) {
      setCheck({ kind: 'error', message: errText(e, 'Could not create an ID. Try again.') });
    }
  }

  function reset() {
    Alert.alert(
      'Reset your Mycelium ID?',
      'The secret is deleted from this phone and the lookups saved under the old ID can no longer be read. Remove the old profile in Settings > General > VPN & Device Management, then install the new one.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () =>
            void (async () => {
              await SecureStore.deleteItemAsync(OWN.secret);
              await SecureStore.deleteItemAsync(OWN.id);
              if (prefs.config && isMyceliumConfig(prefs.config)) await prefs.clearConfig();
              setOwn(null);
              setCheck({ kind: 'idle' });
            })(),
        },
      ],
    );
  }

  return (
    <>
      <Step n={1} title="Create your private ID">
        {own ? (
          <>
            <Text style={[styles.body, { color: c.muted }]}>
              Your ID is <Text style={{ color: c.text, fontFamily: t.fonts.mono }}>{own.id}</Text>. It goes into the profile. A separate secret, kept only on this phone, is
              needed to read your lookups.
            </Text>
            <Button label="Reset" onPress={reset} />
          </>
        ) : (
          <>
            <Text style={[styles.body, { color: c.muted }]}>No account needed. This makes a random secret and stores it on this phone.</Text>
            <Button label={busy ? 'Creating…' : 'Create ID'} primary onPress={() => !busy && void create()} />
          </>
        )}
      </Step>

      <Step n={2} title="Install the profile">
        <Text style={[styles.body, { color: c.muted }]}>
          Safari opens and asks to download a configuration profile: tap Allow. Then open Settings, tap Profile Downloaded and Install. If another DNS profile (like NextDNS) is installed, choose Mycelium DNS under Settings &gt;
          General &gt; VPN &amp; Device Management &gt; DNS.
        </Text>
        {own && <Button label="Open profile in Safari" onPress={() => open(myceliumProfileUrl(own.id))} />}
      </Step>

      <Step n={3} title="Test it">
        <Text style={[styles.body, { color: c.muted }]}>Open a website or two, come back, then test.</Text>
        {own && <Button label={busy ? 'Checking…' : 'Save and test'} primary onPress={() => !busy && onTest(own)} />}
      </Step>
    </>
  );
}

function NextDnsSteps({ check, onTest }: { check: Check; onTest: (cfg: CaptureConfig) => void }) {
  const t = useTheme();
  const c = t.colors;
  const prefs = usePrefs();
  const ios = Platform.OS === 'ios';
  const savedNext = prefs.config && !isMyceliumConfig(prefs.config) ? prefs.config : null;
  const [profileId, setProfileId] = useState(savedNext?.profileId ?? '');
  const [apiKey, setApiKey] = useState('');
  const id = profileId.trim();
  const key = apiKey.trim() || savedNext?.apiKey || '';
  const canTest = id.length > 0 && key.length > 0 && check.kind !== 'busy';
  const input = [styles.input, { color: c.text, backgroundColor: c.surface, borderColor: c.separator, borderRadius: t.radius, fontFamily: t.fonts.mono }];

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
          <Button
            label={check.kind === 'busy' ? 'Checking…' : 'Save and test'}
            primary
            onPress={() => {
              if (!canTest) return;
              setApiKey('');
              onTest({ profileId: id, apiKey: key });
            }}
          />
        </View>
        <Text style={[styles.body, { color: c.muted }]}>The key stays on this phone, in the secure store.</Text>
      </Step>
    </>
  );
}

function Choice({ label, note, on, onPress }: { label: string; note: string; on: boolean; onPress: () => void }) {
  const t = useTheme();
  const c = t.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      style={[styles.choice, { borderColor: on ? c.accent : c.separator, backgroundColor: c.surface, borderRadius: t.radius }]}
    >
      <Text style={[styles.body, { color: c.text, fontWeight: on ? '700' : '400' }]}>{label}</Text>
      <Text style={[styles.label, { color: c.muted }]}>{note}</Text>
    </Pressable>
  );
}

function Result({ check, mode }: { check: Check; mode: Mode }) {
  const t = useTheme();
  const c = t.colors;
  if (check.kind === 'error') return <Text style={[styles.body, styles.gap, { color: c.danger }]}>{check.message}</Text>;
  if (check.kind !== 'ok') return null;
  const who = mode === 'mycelium' ? 'The Mycelium server' : 'NextDNS';
  const hint = mode === 'mycelium' ? 'Check that the profile is installed' : 'Check step 2';
  return (
    <View style={[styles.result, styles.gap]}>
      <Text style={[styles.body, { color: c.text }]}>
        {check.lookups > 0
          ? `Connected. ${who} saw ${check.lookups} lookups from the last 10 minutes. Demo mode is now off.`
          : `Connected, but no lookups from the last 10 minutes yet. ${hint}, use the phone for a minute, then open Live. Demo mode is now off.`}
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
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18, marginTop: 20 },
  gap: { marginTop: 12 },
  step: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 18, paddingTop: 14 },
  stepTitle: { fontSize: 18, marginBottom: 8 },
  stepBody: { gap: 10, alignItems: 'flex-start' },
  label: { fontSize: 13, marginTop: 4 },
  input: { alignSelf: 'stretch', fontSize: 15, paddingHorizontal: 12, paddingVertical: 10, borderWidth: StyleSheet.hairlineWidth },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  choice: { flexGrow: 1, flexBasis: 140, borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 10 },
  result: { gap: 10, alignSelf: 'stretch' },
});
