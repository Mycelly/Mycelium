import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { fetchContacts } from '../capture';
import { useTheme } from '../theme';
import { Button } from './common';
import { NEXTDNS_NOTICE } from './data';
import { usePrefs } from './prefs';

type Check = { kind: 'idle' } | { kind: 'testing' } | { kind: 'error'; message: string } | { kind: 'ok'; lookups: number };

const open = (url: string) => void Linking.openURL(url);

export function SetupScreen() {
  const t = useTheme();
  const c = t.colors;
  const prefs = usePrefs();
  const [profileId, setProfileId] = useState(prefs.config?.profileId ?? '');
  const [apiKey, setApiKey] = useState('');
  const [check, setCheck] = useState<Check>({ kind: 'idle' });

  const id = profileId.trim();
  const key = apiKey.trim() || prefs.config?.apiKey || '';
  const canTest = id.length > 0 && key.length > 0 && check.kind !== 'testing';
  const ios = Platform.OS === 'ios';

  async function saveAndTest() {
    setCheck({ kind: 'testing' });
    const config = { profileId: id, apiKey: key };
    try {
      const got = await fetchContacts(config, new Date(Date.now() - 10 * 60_000).toISOString());
      await prefs.saveConfig(config);
      prefs.setDemo(false);
      setApiKey('');
      setCheck({ kind: 'ok', lookups: got.length });
    } catch (e) {
      setCheck({ kind: 'error', message: e instanceof Error && e.message ? e.message : 'Could not save. Try again.' });
    }
  }

  const input = [styles.input, { color: c.text, backgroundColor: c.surface, borderColor: c.separator, borderRadius: t.radius, fontFamily: t.fonts.mono }];
  const heading = t.design === 'console' ? t.fonts.mono : t.fonts.display;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={ios ? 'padding' : undefined}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ backgroundColor: c.bg }} contentContainerStyle={styles.content}>
        <Text style={[styles.body, { color: c.muted }]}>
          Mycelium reads your lookups from NextDNS, a free encrypted DNS service. This takes about three minutes.
        </Text>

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
            placeholder={prefs.config ? 'Saved. Paste to replace' : 'Paste your key'}
            placeholderTextColor={c.faint}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            textContentType="password"
            style={input}
          />
          <View style={styles.btns}>
            <Button label={check.kind === 'testing' ? 'Checking…' : 'Save and test'} primary onPress={() => canTest && void saveAndTest()} />
          </View>
          <Result check={check} />
        </Step>

        <Text style={[styles.small, { color: c.muted, fontFamily: t.design === 'console' ? t.fonts.mono : undefined }]}>
          {`The key stays on this phone, in the secure store. ${NEXTDNS_NOTICE}`}
        </Text>
        <Text style={[styles.small, styles.gap, { color: c.faint, fontFamily: heading }]}>You can change or remove these later in Settings.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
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
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18, marginTop: 20 },
  gap: { marginTop: 8 },
  step: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 18, paddingTop: 14 },
  stepTitle: { fontSize: 18, marginBottom: 8 },
  stepBody: { gap: 10, alignItems: 'flex-start' },
  label: { fontSize: 13, marginTop: 4 },
  input: { alignSelf: 'stretch', fontSize: 15, paddingHorizontal: 12, paddingVertical: 10, borderWidth: StyleSheet.hairlineWidth },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  result: { gap: 10, alignSelf: 'stretch' },
});
