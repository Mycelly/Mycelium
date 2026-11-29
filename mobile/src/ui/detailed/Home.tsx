// Detailed Home: stats, 24-hour chart by category, what needs blocking, top companies with their share.
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../../theme/Text';

import { sourceName } from '../../capture';
import { DEMO_LABEL } from '../../mocks';
import { useTheme } from '../../theme';
import { categoryColor, SPACE, TYPE } from '../../theme/soft';
import type { Contact, Summary } from '../../types';
import { useBlocking } from '../blocking';
import { Refresh } from '../common';
import { byCategory, categoryLabel, timeAgo } from '../data';
import { useSource } from '../live';
import { categoryHours, trackerShare } from '../model';
import { Card } from '../soft/Card';
import { DeviceLine, HomeNotReady, openCompany, plural, useHomeStatus } from '../soft/Home';
import { CountUp, Eyebrow, ShareBar, StackedHours } from '../soft/kit';
import { Pill, SectionHeader, SoftButton, StatTile } from '../soft/parts';
import { SoftScreen } from '../soft/Screen';
import { InfoNote } from '../soft/InfoNote';
import { BrainCard } from '../soft/BrainCard';
import { DeviceSwitch } from '../DeviceSwitch';

export function DetailedHome() {
  const { state, status, showStart } = useHomeStatus();
  return (
    <SoftScreen title="Home" subtitle={<DeviceLine status={status[0]} tone={status[1]} />} refreshControl={<Refresh />}>
      {showStart ? <SoftButton label="Start monitoring" icon="play.fill" primary onPress={() => router.push('/setup')} /> : null}
        <DeviceSwitch />
      {state.kind === 'ready' ? <Ready summary={state.summary} contacts={state.contacts} demo={state.demo} error={state.error} /> : <HomeNotReady state={state} />}
    </SoftScreen>
  );
}

function Ready({ summary, contacts, demo, error }: { summary: Summary; contacts: Contact[]; demo: boolean; error?: string }) {
  const t = useTheme();
  const c = t.colors;
  const src = useSource();
  const b = useBlocking();
  const narrow = useWindowDimensions().fontScale >= 1.5;
  const end = demo ? Date.parse(summary.updatedAt) : Date.now();
  const hours = useMemo(() => categoryHours(contacts, end), [contacts, end]);
  const cats = useMemo(() => byCategory(contacts), [contacts]);
  const refused = useMemo(() => contacts.filter((x) => x.status === 'blocked').length, [contacts]);
  const { trackerRequests: hits, totalRequests: total, companies } = summary;
  const max = Math.max(1, ...companies.map((co) => co.hits));
  const from = demo ? DEMO_LABEL : `Live from ${src && src !== 'demo' ? sourceName(src) : 'monitoring'}`;

  return (
    <>
      <View style={{ gap: SPACE.xs }}>
        <Text style={[TYPE.footnote, { color: demo ? c.demoText : c.muted }]}>{`${from} · last 24 hours · updated ${timeAgo(summary.updatedAt)}`}</Text>
        {error ? <Text style={[TYPE.footnote, { color: c.danger }]}>{`Refresh failed: ${error} Showing the last result.`}</Text> : null}
      </View>

      <Card index={0} hero style={styles.hero}>
        <Eyebrow>Tracker lookups</Eyebrow>
        <View style={styles.heroRow}>
          <CountUp value={hits} style={[TYPE.display, { color: c.text }]} />
          <Text style={[TYPE.headline, { color: c.muted }]}>{`${trackerShare(hits, total)}% of ${total.toLocaleString()}`}</Text>
        </View>
        {hits + total > 0 ? <StackedHours hours={hours} /> : null}
        <View style={styles.axis}>
          <Text style={[TYPE.footnote, { color: c.muted }]}>24 h ago</Text>
          <Text style={[TYPE.footnote, { color: c.muted }]}>now</Text>
        </View>
        {cats.length > 0 ? <ShareBar parts={cats.map((x) => ({ key: x.category, label: categoryLabel(x.category), value: x.hits, color: categoryColor(x.category, t) }))} /> : null}
        <Text style={[TYPE.footnote, { color: c.muted }]}>Grey: lookups that are not trackers.</Text>
      </Card>

      <View style={[styles.tiles, narrow && styles.tilesCol]}>
        <StatTile index={1} value={companies.length} label="companies" />
        <StatTile index={2} value={b.domains.length} label="tracker domains" />
        {refused > 0 ? <StatTile index={3} value={refused} label="refused" /> : null}
      </View>

      {b.available && b.loaded ? (
        <Card index={4} onPress={() => router.navigate('/companies')} accessibilityLabel={b.needsDomains > 0 ? `${b.needsDomains} tracker domains not blocked. Review` : 'Every tracker domain seen is blocked'} style={styles.needs}>
          <View style={styles.needsRow}>
            <Pill label={b.needsDomains > 0 ? 'Needs blocking' : 'All blocked'} tone={b.needsDomains > 0 ? 'danger' : 'good'} />
            {b.shield ? <Text style={[TYPE.footnote, { color: b.shield.on ? c.good : c.muted }]}>{b.shield.on ? 'Block known trackers on' : 'Block known trackers off'}</Text> : null}
          </View>
          <Text style={[TYPE.headline, { color: c.text }]}>
            {b.needsDomains > 0 ? `${plural(b.needsDomains, 'domain', 'domains')} from ${plural(b.needsCompanies, 'company', 'companies')} not blocked` : 'Every tracker domain seen is blocked'}
          </Text>
          {b.error ? <Text style={[TYPE.footnote, { color: c.danger }]}>{b.error}</Text> : null}
        </Card>
      ) : null}

      <SectionHeader title="Top companies" action={companies.length > 5 ? { label: 'See all', onPress: () => router.navigate('/companies') } : undefined} />
      {companies.length === 0 ? (
        <Card><Text style={[TYPE.body, { color: c.muted }]}>No tracker lookups in the last 24 hours.</Text></Card>
      ) : (
        <Card index={5} padded={false}>
          {companies.slice(0, 5).map((co, i) => (
            <View key={co.company}>
              {i > 0 ? <View style={[styles.sep, { backgroundColor: c.separator }]} /> : null}
              <CompanyBar name={co.company} category={co.category} hits={co.hits} max={max} needs={b.available && b.loaded ? b.companies.find((x) => x.company === co.company)?.needs ?? 0 : 0} />
            </View>
          ))}
        </Card>
      )}

      <BrainCard contacts={contacts} demo={demo} />
      <InfoNote src={src} />
    </>
  );
}

/** Company row with a bar sized by lookups (Detailed Home and Companies). */
export function CompanyBar({ name, category, hits, max, needs, sub }: { name: string; category: string; hits: number; max: number; needs: number; sub?: string }) {
  const t = useTheme();
  const c = t.colors;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${categoryLabel(category)}, ${plural(hits, 'lookup', 'lookups')}${needs > 0 ? `, ${needs} not blocked` : ''}`}
      onPress={() => openCompany(name)}
      style={({ pressed }) => [styles.barRow, { backgroundColor: pressed ? c.separator : 'transparent' }]}
    >
      <View style={styles.barInner}>
        <View style={styles.barHead}>
          <View style={[styles.catDot, { backgroundColor: categoryColor(category, t) }]} />
          <Text style={[TYPE.headline, { color: c.text, flex: 1 }]} numberOfLines={1}>{name}</Text>
          {needs > 0 ? <Pill label={`${needs} not blocked`} tone="danger" dot={false} /> : null}
          <Text style={[TYPE.headline, { color: c.text, fontVariant: ['tabular-nums'] }]}>{hits.toLocaleString()}</Text>
        </View>
        <View style={[styles.track, { backgroundColor: c.track }]}>
          <View style={{ width: `${Math.max(2, (hits / max) * 100)}%`, height: 4, borderRadius: 2, backgroundColor: categoryColor(category, t) }} />
        </View>
        <Text style={[TYPE.footnote, { color: c.muted }]}>{sub ?? categoryLabel(category)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { gap: SPACE.m - 4, padding: SPACE.l },
  heroRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: SPACE.s, flexWrap: 'wrap' },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -6 },
  tiles: { flexDirection: 'row', gap: SPACE.s },
  tilesCol: { flexDirection: 'column' },
  needs: { gap: SPACE.s, padding: SPACE.l - 4 },
  needsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.s, flexWrap: 'wrap' },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: SPACE.m },
  barRow: { paddingHorizontal: SPACE.m, paddingVertical: 12 },
  barInner: { gap: 6, width: '100%' },
  barHead: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  catDot: { width: 10, height: 10, borderRadius: 5 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
});
