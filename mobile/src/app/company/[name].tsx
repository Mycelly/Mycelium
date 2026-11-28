import { Stack, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';

import { useTheme } from '../../theme';
import { NotReady } from '../../ui/common';
import { useData } from '../../ui/live';
import { NativeCompany } from '../../ui/native/Company';
import { SoftCompany } from '../../ui/soft/Company';

export default function CompanyScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const t = useTheme();
  const { state: data } = useData();
  if (data.kind !== 'ready') return <NotReady state={data} />;

  const company = data.summary.companies.find((c) => c.company === name);
  if (!company) {
    return (
      <View style={{ flex: 1, padding: 16, backgroundColor: t.colors.bg }}>
        <Stack.Screen options={{ title: 'Not found' }} />
        <Text style={{ color: t.colors.muted, fontSize: 15 }}>No lookups to {name} in this data.</Text>
      </View>
    );
  }
  return (
    <>
      <Stack.Screen options={{ title: company.company }} />
      {t.design === 'soft' ? (
        <SoftCompany company={company} contacts={data.contacts} demo={data.demo} updatedAt={data.summary.updatedAt} />
      ) : (
        <NativeCompany company={company} contacts={data.contacts} demo={data.demo} />
      )}
    </>
  );
}
