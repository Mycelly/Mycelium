import { StyleSheet, Text } from 'react-native';

import { DEMO_LABEL } from '../../mocks';
import { useTheme } from '../../theme';
import type { CompanySummary, Contact } from '../../types';
import { appName } from '../apps';
import { useBlocking } from '../blocking';
import { categoryBlurb, categoryLabel, timeAgo, trackerHours } from '../data';
import { Card } from './Card';
import { HeroCard } from './HeroCard';
import { iconFor, plural } from './Home';
import { ListCard, ListRow, Pill, SectionHeader } from './parts';
import { SoftPushedScreen } from './Screen';

interface Props { company: CompanySummary; contacts: Contact[]; demo: boolean; updatedAt: string }

/** Company detail in Soft. The native header shows the company name and the back button. */
export function SoftCompany({ company, contacts, demo, updatedAt }: Props) {
  const t = useTheme();
  const blocking = useBlocking();
  const own = contacts.filter((c) => c.company === company.company);
  const series = trackerHours(own, demo ? Date.parse(updatedAt) : Date.now());
  const domains = blocking.forCompany(company.company);
  const { icon, glyph } = iconFor(company.category);

  return (
    <SoftPushedScreen>
      {demo ? <Text style={[styles.small, { color: t.colors.demoText }]}>{DEMO_LABEL}</Text> : null}

      <HeroCard
        index={0}
        label={`${categoryLabel(company.category)} · last 24 hours`}
        value={company.hits}
        caption={`${company.hits === 1 ? 'lookup' : 'lookups'} · last seen ${timeAgo(company.lastSeen)}`}
        series={series}
        highlight={[23]}
      />

      <Card index={1} style={styles.about}>
        <Text style={[styles.cardTitle, { color: t.colors.text }]}>{categoryLabel(company.category)}</Text>
        <Text style={[styles.body, { color: t.colors.muted }]}>{categoryBlurb(company.category)}</Text>
      </Card>

      <SectionHeader title={`Domains · ${domains.length}`} />
      <ListCard index={2}>
        {domains.map((d) => (
          <ListRow
            key={d.domain}
            title={d.domain}
            subtitle={`${plural(d.hits, 'lookup', 'lookups')} · ${timeAgo(d.lastSeen)}`}
            icon={icon}
            glyph={glyph}
            right={d.status === 'blocked' ? <Pill label="Blocked by DNS" tone="good" dot={false} /> : null}
          />
        ))}
      </ListCard>

      {company.apps.length > 0 ? (
        <>
          <SectionHeader title="Apps (from App Privacy Report)" />
          <ListCard index={3}>
            {company.apps.map((a) => (
              <ListRow key={a} title={appName(a) ?? a} subtitle={appName(a) ? a : undefined} icon="app.fill" glyph="▢" />
            ))}
          </ListCard>
        </>
      ) : null}
    </SoftPushedScreen>
  );
}

const styles = StyleSheet.create({
  small: { fontSize: 13, lineHeight: 18 },
  about: { gap: 8, padding: 24 },
  cardTitle: { fontSize: 18, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 20 },
});
