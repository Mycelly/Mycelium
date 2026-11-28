import { router } from 'expo-router';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { DESIGNS, useTheme } from '../theme';
import { noticeFor } from './data';
import { Group, Note, Row, SectionHeader } from './native/list';
import { useNextDnsForm } from './nextdnsForm';
import { usePrefs } from './prefs';

export function SettingsScreen() {
  const t = useTheme();
  const c = t.colors;
  const prefs = usePrefs();
  const { saved, profileId, setProfileId, apiKey, setApiKey, busy, canReuseKey, canSave, save, remove } = useNextDnsForm();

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
        <Note>Demo mode shows made-up example data. It is labelled on every screen. Turn it off to see the lookups from This phone.</Note>

        <SectionHeader>Devices and setup</SectionHeader>
        <Group>
          <Row title="Start monitoring" subtitle="Set up This phone or add a device" chevron onPress={() => router.push('/setup')} />
        </Group>
        {saved === 'mycelium' && (
          <Group>
            <Row title="Mycelium server" subtitle={`In use · ID ${prefs.config!.profileId.trim()}`} />
            <Pressable accessibilityRole="button" onPress={remove}>
              <Text style={[styles.action, { color: c.danger }]}>Stop monitoring on this phone</Text>
            </Pressable>
          </Group>
        )}
        {saved === 'mycelium' && <Note>To change it, use Start monitoring. Saving NextDNS details below replaces the Mycelium server.</Note>}

        <SectionHeader>Advanced: NextDNS</SectionHeader>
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
              <Text style={[styles.action, { color: c.danger }]}>Stop monitoring on this phone</Text>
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
