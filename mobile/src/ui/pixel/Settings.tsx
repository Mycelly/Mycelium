import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { type Device, listDevices, onDevicesChanged, THIS_PHONE } from '../../capture/devices';
import { noticeFor } from '../data';
import { useViewDevice } from '../device';
import { DesignPicker } from '../DesignPicker';
import { useNextDnsForm } from '../nextdnsForm';
import { APPEARANCES, usePrefs } from '../prefs';
import { PixButton, PixList, PixPanel, PixRow, PixScreen, PixSection, usePix } from './kit';

function useDevices(): Device[] {
  const [list, setList] = useState<Device[]>([]);
  useEffect(() => {
    let live = true;
    const load = () => void listDevices().then((d) => live && setList(d), () => live && setList([]));
    load();
    const off = onDevicesChanged(load);
    return () => { live = false; off(); };
  }, []);
  return list;
}

/** Pixel Settings: same sections and data as Soft. */
export function PixelSettings() {
  const { t, c, k, text } = usePix();
  const prefs = usePrefs();
  const devices = useDevices();
  const viewDevice = useViewDevice();
  const form = useNextDnsForm();
  const shownId = prefs.config?.profileId.trim();
  const input = [text(15), styles.input, { fontFamily: t.fonts.mono, backgroundColor: c.bg, borderColor: k.border, borderWidth: k.bw }];

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <PixScreen title="Settings">
        <PixSection title="Devices" />
        <PixList>
          {devices.length === 0 ? (
            <PixRow key="none" title={THIS_PHONE} subtitle="Not monitored yet" icon="iphone" />
          ) : (
            devices.map((d) => (
              <PixRow
                key={d.id}
                title={d.self ? THIS_PHONE : d.name}
                subtitle={!prefs.demo && d.id === shownId ? 'Shown on Home and Live' : d.self ? 'This phone' : 'Other device'}
                icon={d.self ? 'iphone' : 'laptopcomputer'}
                selected={!prefs.demo && d.id === shownId}
                onPress={() => void viewDevice(d.id)}
              />
            ))
          )}
          <PixRow key="manage" title="Manage devices" subtitle="Add, rename or remove devices" icon="slider.horizontal.3" onPress={() => router.push('/setup')} />
        </PixList>
        <PixButton label="Start monitoring or add a device" primary onPress={() => router.push('/setup')} />

        <PixSection title="Design" />
        <PixPanel style={styles.picker}><DesignPicker /></PixPanel>
        <Text style={text(12, c.muted)}>All designs show the same data. Your choice is saved on this phone.</Text>

        <PixSection title="Appearance" />
        <PixList>
          {APPEARANCES.map((a) => (
            <PixRow
              key={a.id}
              title={a.label}
              icon={a.id === 'system' ? 'circle.lefthalf.filled' : a.id === 'light' ? 'sun.max.fill' : 'moon.fill'}
              selected={prefs.appearance === a.id}
              onPress={() => prefs.setAppearance(a.id)}
            />
          ))}
        </PixList>

        <PixSection title="Demo mode" />
        <PixList>
          <PixRow
            key="demo"
            title="Show demo data"
            subtitle="Made-up example data, labelled on every screen"
            right={<Switch value={prefs.demo} onValueChange={prefs.setDemo} trackColor={{ true: c.accent }} accessibilityLabel="Demo mode" />}
          />
        </PixList>

        <PixSection title="Advanced" />
        <PixPanel style={styles.form}>
          <Text style={text(18)}>NextDNS</Text>
          <Text style={text(13, c.muted)}>
            {form.saved === 'mycelium'
              ? 'Monitoring uses the Mycelium server now. Saving NextDNS details here replaces it.'
              : 'Use your own NextDNS profile instead of the Mycelium server. Find both values at my.nextdns.io (Setup and Account).'}
          </Text>
          <View style={styles.field}>
            <Text style={text(13)}>NextDNS profile ID</Text>
            <TextInput value={form.profileId} onChangeText={form.setProfileId} placeholder="abc123" placeholderTextColor={c.faint} autoCapitalize="none" autoCorrect={false} style={input} accessibilityLabel="NextDNS profile ID" />
          </View>
          <View style={styles.field}>
            <Text style={text(13)}>NextDNS API key</Text>
            <TextInput
              value={form.apiKey}
              onChangeText={form.setApiKey}
              placeholder={form.canReuseKey ? 'Saved. Type to replace' : 'Paste your key'}
              placeholderTextColor={c.faint}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              textContentType="password"
              style={input}
              accessibilityLabel="NextDNS API key"
            />
          </View>
          <View style={styles.row}>
            <PixButton label={form.busy ? 'Saving…' : 'Save'} onPress={() => void form.save()} />
            {form.saved ? (
              <Pressable accessibilityRole="button" onPress={form.remove} hitSlop={8} style={styles.remove}>
                <Text style={text(15, c.danger)}>Stop monitoring on this phone</Text>
              </Pressable>
            ) : null}
          </View>
          {!form.canSave && form.profileId.trim() ? <Text style={text(13, c.muted)}>Paste the API key to save.</Text> : null}
        </PixPanel>
        <Text style={text(12, c.muted)}>{`Keys and secrets are stored only on this phone, in the secure store. ${noticeFor(form.saved)}`}</Text>
      </PixScreen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  picker: { padding: 8 },
  form: { gap: 14 },
  field: { gap: 6 },
  input: { minHeight: 44, paddingHorizontal: 12 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 16 },
  remove: { minHeight: 44, justifyContent: 'center' },
});
