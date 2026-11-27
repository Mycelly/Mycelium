import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { fetchContacts, summarize } from '../capture';
import { DEMO_LABEL, mockConfig } from '../mocks';
import type { Summary } from '../types';

export default function Index() {
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    fetchContacts(mockConfig).then((c) => setSummary(summarize(c)));
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Mycelium</Text>
      <Text>{DEMO_LABEL}</Text>
      {summary && (
        <Text>
          {summary.trackerRequests} of {summary.totalRequests} lookups went to {summary.companies.length} tracker companies.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 },
  title: { fontSize: 24, fontWeight: '600' },
});
