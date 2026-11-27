import { ScrollView, View } from 'react-native';

import { useTheme } from '../../theme';
import type { CompanySummary, Contact } from '../../types';
import { appName } from '../apps';
import { DemoBadge } from '../common';
import { categoryBlurb, categoryLabel, domainRows, shortAgo } from '../data';
import { Figures, H3, Hero, Kicker, Line, reportStyles, Sub } from './parts';

interface Props { company: CompanySummary; contacts: Contact[]; demo: boolean }

export function ReportCompany({ company, contacts, demo }: Props) {
  const t = useTheme();
  const rows = domainRows(company, contacts);
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: t.colors.bg }} contentContainerStyle={reportStyles.content}>
      <Kicker>{categoryLabel(company.category)}</Kicker>
      {demo && <View style={reportStyles.badge}><DemoBadge /></View>}
      <Hero>{company.company}</Hero>
      <Sub>{categoryBlurb(company.category)}</Sub>
      <Figures items={[[String(company.hits), 'lookups'], [String(company.domains.length), 'domains'], [shortAgo(company.lastSeen), 'last seen']]} />

      <H3 first>Domains contacted</H3>
      {rows.map((r) => <Line key={r.domain} title={r.domain} mono right={r.blocked ? 'blocked' : String(r.hits)} />)}

      {company.apps.length > 0 && (
        <>
          <H3>Apps (from App Privacy Report)</H3>
          {company.apps.map((a) => <Line key={a} title={appName(a) ?? a} sub={appName(a) ? a : undefined} right="" />)}
        </>
      )}
    </ScrollView>
  );
}
