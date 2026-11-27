import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../theme';
import type { CompanySummary, Contact } from '../../types';
import { appName } from '../apps';
import { DemoBadge } from '../common';
import { categoryBlurb, domainRows, shortAgo } from '../data';
import { CNote, consoleStyles, Lbl, Log, LogRow, Pill, Tiles } from './parts';

interface Props { company: CompanySummary; contacts: Contact[]; demo: boolean }

export function ConsoleCompany({ company, contacts, demo }: Props) {
  const t = useTheme();
  const c = t.colors;
  const rows = domainRows(company, contacts);
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.bg }} contentContainerStyle={consoleStyles.content}>
      <View style={consoleStyles.top}>
        <Text style={styles.h2} numberOfLines={1}>{company.company}</Text>
        {demo && <DemoBadge />}
      </View>
      <View style={styles.tag}><Pill color={c.accent} border="#1f5c52">{company.category}</Pill></View>

      <Tiles
        items={[
          { n: String(company.hits), label: 'lookups', hi: true },
          { n: String(company.domains.length), label: 'domains' },
          { n: shortAgo(company.lastSeen), label: 'last seen' },
        ]}
      />

      <Lbl>Domains</Lbl>
      <Log>
        {rows.map((r) => (
          <LogRow
            key={r.domain}
            ts={r.lastSeen ? `-${shortAgo(r.lastSeen)}` : ''}
            text={r.domain}
            right={r.blocked ? 'blocked' : `ok ×${r.hits}`}
            rightColor={r.blocked ? c.danger : c.accent}
          />
        ))}
      </Log>

      {company.apps.length > 0 && (
        <>
          <View style={consoleStyles.gap} />
          <Lbl>Apps · App Privacy Report</Lbl>
          <Log>
            {company.apps.map((a) => <LogRow key={a} ts="app" text={a} right={appName(a) ?? ''} />)}
          </Log>
        </>
      )}

      <CNote>{categoryBlurb(company.category)}</CNote>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  h2: { flexShrink: 1, fontSize: 24, fontWeight: '700', color: '#ffffff' },
  tag: { flexDirection: 'row', marginBottom: 14 },
});
