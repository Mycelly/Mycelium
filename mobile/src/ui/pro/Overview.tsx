// Pro Overview: every count at a glance, hourly chart, top tracker domains, categories. Dense and monospace.
import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { sourceName } from '../../capture';
import { DEMO_LABEL } from '../../mocks';
import { useTheme } from '../../theme';
import { categoryColor, SPACE, TYPE } from '../../theme/soft';
import type { Contact, Summary } from '../../types';
import { useBlocking } from '../blocking';
import { Refresh } from '../common';
import { byCategory, categoryLabel, noticeFor, timeAgo } from '../data';
import { useSource } from '../live';
import { categoryHours, domainTable, sortRows, trackerShare } from '../model';
import { Card } from '../soft/Card';
import { BrainCard } from '../soft/BrainCard';
import { DeviceLine, HomeNotReady, useHomeStatus } from '../soft/Home';
import { StackedHours, useToast } from '../soft/kit';
import { SectionHeader, SoftButton } from '../soft/parts';
import { SoftScreen } from '../soft/Screen';
import { Copied, DomainLine, proStyles, StatGrid } from './parts';

export function ProOverview() {
  const { state, status, showStart } = useHomeStatus();
  const [copied, setCopied] = useToast();
  return (
    <View style={{ flex: 1 }}>
      <SoftScreen title="Overview" subtitle={<DeviceLine status={status[0]} tone={status[1]} />} refreshControl={<Refresh />}>
        {showStart ? <SoftButton label="Start monitoring" icon="play.fill" primary onPress={() => router.push('/setup')} /> : null}
        {state.kind === 'ready' ? <Ready summary={state.summary} contacts={state.contacts} demo={state.demo} error={state.error} onCopied={setCopied} /> : <HomeNotReady state={state} />}
      </SoftScreen>
      <Copied domain={copied} />
    </View>
  );
}

function Ready({ summary, contacts, demo, error, onCopied }: { summary: Summary; contacts: Contact[]; demo: boolean; error?: string; onCopied: (d: string) => void }) {
  const t = useTheme();
  const c = t.colors;
  const src = useSource();
  const b = useBlocking();
  const rows = useMemo(() => domainTable(contacts, b.domains, new Set(b.list)), [contacts, b.domains, b.list]);
  const top = useMemo(() => sortRows(rows.filter((r) => r.company), 'hits').slice(0, 8), [rows]);
  const hours = useMemo(() => categoryHours(contacts, demo ? Date.parse(summary.updatedAt) : Date.now()), [contacts, demo, summary.updatedAt]);
  const cats = useMemo(() => byCategory(contacts), [contacts]);
  const refused = contacts.filter((x) => x.status === 'blocked').length;
  const { trackerRequests: hits, totalRequests: total } = summary;
  const from = demo ? DEMO_LABEL : `${src && src !== 'demo' ? sourceName(src) : 'monitoring'} · -24h · ${timeAgo(summary.updatedAt)}`;

  return (
    <>
      <View style={{ gap: SPACE.xs }}>
        <Text style={[TYPE.footnote, { color: demo ? c.demoText : c.muted, fontFamily: t.fonts.mono }]}>{from}</Text>
        {error ? <Text style={[TYPE.footnote, { color: c.danger }]}>{`Refresh failed: ${error}`}</Text> : null}
      </View>
      <StatGrid
        items={[
          { label: 'lookups', value: total },
          { label: 'tracker', value: hits, tone: hits > 0 ? 'danger' : undefined },
          { label: 'share', value: `${trackerShare(hits, total)}%` },
          { label: 'domains', value: rows.length },
          { label: 'companies', value: summary.companies.length },
          { label: 'refused', value: refused, tone: refused > 0 ? 'good' : undefined },
          { label: 'not blocked', value: b.available ? b.needsDomains : '–', tone: b.available && b.needsDomains > 0 ? 'danger' : undefined },
          { label: 'block list', value: b.available ? b.list.length : '–' },
          { label: 'known trackers', value: b.shield ? (b.shield.on ? 'on' : 'off') : '–', tone: b.shield?.on ? 'good' : undefined },
        ]}
      />

      <Card style={styles.chart}>
        <StackedHours hours={hours} height={64} />
        <View style={styles.axis}>
          <Text style={[styles.mono, { color: c.muted, fontFamily: t.fonts.mono }]}>-24h</Text>
          <Text style={[styles.mono, { color: c.muted, fontFamily: t.fonts.mono }]}>now</Text>
        </View>
        {cats.map((x) => (
          <View key={x.category} style={styles.catRow}>
            <View style={[styles.dot, { backgroundColor: categoryColor(x.category, t.dark) }]} />
            <Text style={[styles.mono, { color: c.text, fontFamily: t.fonts.mono, flex: 1 }]}>{categoryLabel(x.category).toLowerCase()}</Text>
            <Text style={[styles.mono, { color: c.text, fontFamily: t.fonts.mono }]}>{`${x.hits}  ${trackerShare(x.hits, hits)}%`}</Text>
          </View>
        ))}
      </Card>
      {b.error ? <Text style={[TYPE.footnote, { color: c.danger }]}>{b.error}</Text> : null}

      <SectionHeader title="Top tracker domains" action={{ label: 'All domains', onPress: () => router.navigate('/companies') }} />
      {top.length === 0 ? (
        <Card><Text style={[TYPE.body, { color: c.muted }]}>No tracker lookups in the last 24 hours.</Text></Card>
      ) : (
        <Card padded={false}>
          {top.map((r, i) => (
            <View key={r.domain}>
              {i > 0 ? <View style={[proStyles.sep, { backgroundColor: c.separator }]} /> : null}
              <DomainLine r={r} onCopied={onCopied} />
            </View>
          ))}
        </Card>
      )}
      <Text style={[TYPE.footnote, { color: c.muted }]}>Long-press a domain to copy it.</Text>
      <BrainCard contacts={contacts} demo={demo} />

      <Text style={[TYPE.footnote, { color: c.muted }]}>{noticeFor(src)}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  chart: { gap: SPACE.s },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  mono: { fontSize: 12, lineHeight: 16 },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
