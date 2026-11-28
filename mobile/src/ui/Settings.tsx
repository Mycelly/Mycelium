import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { captureSource, isMyceliumConfig } from '../capture';
import { DESIGNS, useTheme } from '../theme';
import { noticeFor } from './data';
import { Group, Note, Row, SectionHeader } from './native/list';
import { usePrefs } from './prefs';

export function SettingsScreen() {
  const t = useTheme();
  const c = t.colors;
  const prefs = usePrefs();
  const saved = prefs.config ? captureSource(prefs.config) : null;
  const [profileId, setProfileId] = useState(saved === 'nextdns' ? prefs.config!.profileId : '');
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);

  // Reuse the saved key only for NextDNS -> NextDNS. Never send the Mycelium secret to NextDNS as an API key.
  const canReuseKey = saved === 'nextdns' && !isMyceliumConfig({ profileId, apiKey: '' });
  const key = apiKey.trim() || (canReuseKey ? prefs.config!.apiKey : '');
  const canSave = profileId.trim().length > 0 && key.length > 0;

  async function save() {
    if (!canSave) return;
    setBusy(true);
    try {
      await prefs.saveConfig({ profileId: profileId.trim(), apiKey: key });
      setApiKey('');
    } catch {
      Alert.alert('Could not save', 'The secure store on this phone refused the value. Try again.');
    } finally {
      setBusy(false);
    }
  }

  function remove() {
    const body = saved === 'mycelium'
      ? 'The Mycelium server ID and secret are deleted from this phone. The DNS profile stays installed until you remove it in iPhone Settings.'
      : 'The NextDNS profile ID and API key are deleted from this phone.';
    Alert.alert('Remove live capture details?', body, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { void prefs.clearConfig(); setProfileId(''); setApiKey(''); } },
    ]);
  }

  const input = [styles.input, { color: c.text, fontFamily: t.fonts.mono }];

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: c.bg }}
        contentContainerStyle={styles.content}
      >
        <SectionHeader>Data</SectionHeader>
        <Group>
          <Row
            title="Demo mode"
            right={
              <Switch
                value={prefs.demo}
                onValueChange={prefs.setDemo}
                trackColor={{ true: c.accent }}
                accessibilityLabel="Demo mode"
              />
            }
          />
        </Group>
        <Note>Demo mode shows made-up example data. It is labelled on every screen. Turn it off to see your own lookups from live capture.</Note>

        <SectionHeader>App Privacy Report</SectionHeader>
        <Group>
          <Row title="Import report" subtitle="Per-app trackers from an iPhone .ndjson file" chevron onPress={() => router.push('/report')} />
        </Group>

        <SectionHeader>Live capture</SectionHeader>
        <Group>
          <Row title="Guided setup" subtitle="Mycelium server or NextDNS, step by step" chevron onPress={() => router.push('/setup')} />
        </Group>
        {saved === 'mycelium' && (
          <Group>
            <Row title="Mycelium server" subtitle={`In use · ID ${prefs.config!.profileId.trim()}`} />
            <Pressable accessibilityRole="button" onPress={remove}>
              <Text style={[styles.action, { color: c.danger }]}>Remove live capture details</Text>
            </Pressable>
          </Group>
        )}
        {saved === 'mycelium' && <Note>To change it, use Guided setup. Saving NextDNS details below replaces the Mycelium server.</Note>}

        <SectionHeader>NextDNS</SectionHeader>
        <Group>
          <View style={styles.field}>
            <Text style={[styles.label, { color: c.text }]}>NextDNS profile ID</Text>
            <TextInput
              value={profileId}
              onChangeText={setProfileId}
              placeholder="abc123"
              placeholderTextColor={c.faint}
              autoCapitalize="none"
              autoCorrect={false}
              style={input}
            />
          </View>
          <View style={styles.field}>
            <Text style={[styles.label, { color: c.text }]}>NextDNS API key</Text>
            <TextInput
              value={apiKey}
              onChangeText={setApiKey}
              placeholder={canReuseKey ? 'Saved. Type to replace' : 'Paste your key'}
              placeholderTextColor={c.faint}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              textContentType="password"
              style={input}
            />
          </View>
          <Pressable accessibilityRole="button" disabled={!canSave || busy} onPress={save}>
            <Text style={[styles.action, { color: canSave && !busy ? c.accent : c.faint }]}>{busy ? 'Saving…' : 'Save'}</Text>
          </Pressable>
          {saved === 'nextdns' ? (
            <Pressable accessibilityRole="button" onPress={remove}>
              <Text style={[styles.action, { color: c.danger }]}>Remove live capture details</Text>
            </Pressable>
          ) : null}
        </Group>
        <Note>{`Keys and secrets are stored only on this phone, in the secure store. NextDNS: find both values at my.nextdns.io (Setup and Account). ${noticeFor(saved)}`}</Note>

        <SectionHeader>Design</SectionHeader>
        <Group>
          {DESIGNS.map((d) => {
            const ok = d.ready;
            const selected = prefs.design === d.id;
            return (
              <Row
                key={d.id}
                title={d.name}
                subtitle={ok ? d.hint : 'Coming next'}
                onPress={ok ? () => prefs.setDesign(d.id) : undefined}
                right={selected ? <Text style={[styles.check, { color: c.accent }]}>✓</Text> : undefined}
              />
            );
          })}
        </Group>
        <Note>All designs show the same data. Your choice is saved on this phone.</Note>
        {__DEV__ ? (
          <Group>
            <Row title="Soft preview" subtitle="Temporary, dev builds only" chevron onPress={() => router.push('/soft-preview')} />
          </Group>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40 },
  field: { paddingHorizontal: 14, paddingVertical: 10 },
  label: { fontSize: 13, marginBottom: 4 },
  input: { fontSize: 15, paddingVertical: 4 },
  action: { fontSize: 16, paddingHorizontal: 14, paddingVertical: 12 },
  check: { fontSize: 18, fontWeight: '600' },
});
