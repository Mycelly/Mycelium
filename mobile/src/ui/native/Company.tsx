import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../theme';
import type { CompanySummary, Contact } from '../../types';
import { DemoBadge } from '../common';
import { categoryBlurb, categoryLabel, domainRows, timeAgo } from '../data';
import { Group, Note, Row, SectionHeader } from './list';

interface Props { company: CompanySummary; contacts: Contact[]; demo: boolean }

export function NativeCompany({ company, contacts, demo }: Props) {
  const t = useTheme();
  const rows = domainRows(company, contacts);
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: t.colors.bg }} contentContainerStyle={styles.content}>
      {demo && <View style={styles.badge}><DemoBadge /></View>}
      <Group>
        <Row title="Category" value={categoryLabel(company.category)} />
        <Row title="Lookups" value={String(company.hits)} />
        <Row title="Last seen" value={timeAgo(company.lastSeen)} />
      </Group>
      <Note>{categoryBlurb(company.category)}</Note>

      <SectionHeader>Domains</SectionHeader>
      <Group>
        {rows.map((r) => (
          <Row
            key={r.domain}
            title={r.domain}
            mono
            subtitle={r.lastSeen ? timeAgo(r.lastSeen) : undefined}
            right={
              r.blocked ? (
                <View style={[styles.pill, { backgroundColor: t.colors.track }]}>
                  <Text style={[styles.pillText, { color: t.colors.muted }]}>blocked</Text>
                </View>
              ) : undefined
            }
          />
        ))}
      </Group>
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
  pill: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 8 },
  pillText: { fontSize: 12 },
});
