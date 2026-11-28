import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { DEMO_LABEL } from '../../mocks';
import { useTheme } from '../../theme';
import type { CompanySummary, Contact } from '../../types';
import { appName } from '../apps';
import { BLOCK_NOTE, useBlocking } from '../blocking';
import type { BlockDomain } from '../blockingView';
import { confirmBlock } from '../native/NeedsBlocking';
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
  const series = useMemo(
    () => trackerHours(contacts.filter((c) => c.company === company.company), demo ? Date.parse(updatedAt) : Date.now()),
    [contacts, company.company, demo, updatedAt],
  );
  const domains = blocking.forCompany(company.company);
  const needs = domains.filter((d) => d.status === 'needs').length;
  const anyYours = domains.some((d) => d.status === 'yours');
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

      <SectionHeader title={blocking.available && needs > 0 ? `Domains · ${needs} not blocked` : `Domains · ${domains.length}`} />
      <ListCard index={2}>
        {domains.map((d) => (
          <ListRow
            key={d.domain}
            title={d.domain}
            subtitle={`${plural(d.hits, 'lookup', 'lookups')} · ${timeAgo(d.lastSeen)}`}
            icon={icon}
            glyph={glyph}
            tone={blocking.available && d.status === 'needs' ? 'danger' : d.status === 'yours' ? 'good' : 'neutral'}
            right={<DomainControl d={d} />}
          />
        ))}
      </ListCard>
      {blocking.error ? <Text style={[styles.small, { color: t.colors.danger }]}>{blocking.error}</Text> : null}
      {anyYours ? <Text style={[styles.small, { color: t.colors.muted }]}>{BLOCK_NOTE}</Text> : null}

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

function SmallAction({ label, a11y, onPress, filled }: { label: string; a11y: string; onPress: () => void; filled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.action, { backgroundColor: filled ? t.colors.danger : 'transparent', opacity: pressed ? 0.6 : 1 }]}
    >
      <Text style={[styles.actionText, { color: filled ? (t.dark ? t.colors.bg : '#ffffff') : t.colors.accent }]}>{label}</Text>
    </Pressable>
  );
}

/** Per-domain status: red "Block" (with confirm), green "Blocked" + Undo, or the DNS service's own block. */
function DomainControl({ d }: { d: BlockDomain }) {
  const t = useTheme();
  const b = useBlocking();
  if (d.status === 'pending') return <ActivityIndicator color={t.colors.muted} accessibilityLabel={`Updating ${d.domain}`} />;
  if (d.status === 'blocked') return <Pill label="Blocked by DNS" tone="good" dot={false} />;
  if (d.status === 'yours') {
    return (
      <View style={styles.controls}>
        <Pill label="Blocked" tone="good" dot={false} />
        <SmallAction label="Undo" a11y={`Undo block of ${d.domain}`} onPress={() => void b.undo(d.domain)} />
      </View>
    );
  }
  if (!b.available) return null;
  return <SmallAction label="Block" a11y={`Block ${d.domain}`} filled onPress={() => confirmBlock(d.domain, d.company, () => void b.block(d.domain))} />;
}

const styles = StyleSheet.create({
  controls: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  action: { borderRadius: 999, paddingHorizontal: 14, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 14, fontWeight: '600' },
  small: { fontSize: 13, lineHeight: 18 },
  about: { gap: 8, padding: 24 },
  cardTitle: { fontSize: 18, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 20 },
});
