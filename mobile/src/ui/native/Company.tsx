import { ScrollView, StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme';
import type { CompanySummary, Contact } from '../../types';
import { DemoBadge } from '../common';
import { categoryBlurb, categoryLabel, timeAgo } from '../data';
import { Group, Note, Row, SectionHeader } from './list';
import { CompanyDomains } from './NeedsBlocking';

interface Props { company: CompanySummary; contacts: Contact[]; demo: boolean }

export function NativeCompany({ company, demo }: Props) {
  const t = useTheme();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: t.colors.bg }} contentContainerStyle={styles.content}>
      {demo && <View style={styles.badge}><DemoBadge /></View>}
      <Group>
        <Row title="Category" value={categoryLabel(company.category)} />
        <Row title="Lookups" value={String(company.hits)} />
        <Row title="Last seen" value={timeAgo(company.lastSeen)} />
      </Group>
      <Note>{categoryBlurb(company.category)}</Note>

      <CompanyDomains company={company.company} />

      {company.apps.length > 0 && (
        <>
          <SectionHeader>Apps (from App Privacy Report)</SectionHeader>
          <Group>{company.apps.map((a) => <Row key={a} title={a} />)}</Group>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  badge: { marginBottom: 14 },
});
