import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Text } from '../../theme/Text';

import { useTheme } from '../../theme';
import { NotReady } from '../../ui/common';
import { useData } from '../../ui/live';
import { usePrefs } from '../../ui/prefs';
import { ProCompany } from '../../ui/pro/Company';
import { SimpleCompany } from '../../ui/simple/Company';
import { SoftCompany } from '../../ui/soft/Company';

export default function CompanyScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const t = useTheme();
  const { view } = usePrefs();
  const { state: data } = useData();
  if (data.kind !== 'ready') return <NotReady state={data} />;

  const company = data.summary.companies.find((c) => c.company === name);
  if (!company) {
    return (
      <View style={{ flex: 1, padding: 16, backgroundColor: t.colors.bg }}>
        <Stack.Screen options={{ title: 'Not found' }} />
        <Text style={{ color: t.colors.muted, fontSize: 17, lineHeight: 22 }}>{`No lookups to ${name} in the last 24 hours.`}</Text>
      </View>
    );
  }
  const props = { company, contacts: data.contacts, demo: data.demo, updatedAt: data.summary.updatedAt };
  return (
    <>
      <Stack.Screen options={{ title: company.company }} />
      {view === 'pro' ? <ProCompany {...props} /> : view === 'detailed' ? <SoftCompany {...props} /> : <SimpleCompany {...props} />}
    </>
  );
}
