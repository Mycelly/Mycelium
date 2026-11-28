// NextDNS fields in Settings (Advanced), shared by every design.
import { useState } from 'react';
import { Alert } from 'react-native';

import { captureSource, isMyceliumConfig } from '../capture';
import { usePrefs } from './prefs';

export function useNextDnsForm() {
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
      ? 'This phone stops showing these lookups here. The ID stays in Setup (Reset ID there deletes it). The DNS profile stays installed until you remove it in iPhone Settings.'
      : 'The NextDNS profile ID and API key are deleted from this phone.';
    Alert.alert('Stop monitoring on this phone?', body, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { void prefs.clearConfig(); setProfileId(''); setApiKey(''); } },
    ]);
  }

  return { saved, profileId, setProfileId, apiKey, setApiKey, busy, canReuseKey, canSave, save, remove };
}
