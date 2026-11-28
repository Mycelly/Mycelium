import { Stack, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';

import { useTheme } from '../../theme';
import { NotReady } from '../../ui/common';
import { useData } from '../../ui/live';
import { ConsoleCompany } from '../../ui/console/Company';
import { NativeCompany } from '../../ui/native/Company';
import { ReportCompany } from '../../ui/report/Company';

export default function CompanyScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const t = useTheme();
  const { state: data } = useData();
  if (data.kind !== 'ready') return <NotReady state={data} />;

  const company = data.summary.companies.find((c) => c.company === name);
  if (!company) {
    return (
      <View style={{ flex: 1, padding: 24, backgroundColor: t.colors.bg }}>
        <Stack.Screen options={{ title: 'Not found' }} />
        <Text style={{ color: t.colors.muted, fontSize: 15 }}>No lookups to {name} in this data.</Text>
      </View>
    );
  }
  const Layout = t.design === 'report' ? ReportCompany : t.design === 'console' ? ConsoleCompany : NativeCompany;
  return (
    <>
      <Stack.Screen options={{ title: t.design === 'native' || t.design === 'soft' ? company.company : '' }} />
      <Layout company={company} contacts={data.contacts} demo={data.demo} />
    </>
  );
}
