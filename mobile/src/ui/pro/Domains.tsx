// Pro Domains: every domain of the last 24 hours. Search, filter with counts, sort, inline Block / Undo / Allow,
// long-press to copy, export through the share sheet.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DEMO_LABEL } from '../../mocks';
import { useTheme } from '../../theme';
import { SPACE, TYPE } from '../../theme/soft';
import { useBlocking } from '../blocking';
import { Refresh } from '../common';
import { domainTable, filterCounts, filterRows, type RowFilter, type RowSort, sortRows } from '../model';
import { Card } from '../soft/Card';
import { DeviceLine, HomeNotReady, useHomeStatus } from '../soft/Home';
import { SearchField, Segmented, useToast } from '../soft/kit';
import { SoftButton } from '../soft/parts';
import { SoftListScreen, SoftScreen } from '../soft/Screen';
import { askExport, useExport } from '../Tools';
import { Copied, DomainLine } from './parts';

export function ProDomains() {
  const t = useTheme();
  const c = t.colors;
  const { state, status, showStart } = useHomeStatus();
  const b = useBlocking();
  const exportData = useExport();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<RowFilter>('all');
  const [sort, setSort] = useState<RowSort>('hits');
  const [copied, setCopied] = useToast();
  const contacts = state.kind === 'ready' ? state.contacts : null;
  const all = useMemo(() => (contacts ? domainTable(contacts, b.domains, new Set(b.list)) : []), [contacts, b.domains, b.list]);
  const counts = useMemo(() => filterCounts(all), [all]);
  const rows = useMemo(() => sortRows(filterRows(all, filter, q), sort), [all, filter, q, sort]);

  if (state.kind !== 'ready') {
    return (
      <SoftScreen title="Domains" subtitle={<DeviceLine status={status[0]} tone={status[1]} />} refreshControl={<Refresh />}>
        {showStart ? <SoftButton label="Start monitoring" icon="play.fill" primary onPress={() => router.push('/setup')} /> : null}
        <HomeNotReady state={state} />
      </SoftScreen>
    );
  }

  const header = (
    <>
      {state.demo ? <Text style={[TYPE.footnote, { color: c.demoText }]}>{DEMO_LABEL}</Text> : null}
      <View style={styles.bar}>
        <View style={{ flex: 1 }}><SearchField value={q} onChange={setQ} placeholder="Search domain or company" /></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Export domains" onPress={() => askExport(exportData)} hitSlop={6} style={({ pressed }) => [styles.export, { borderColor: c.separator, opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[TYPE.footnote, { color: c.accent, fontWeight: '600' }]}>Export</Text>
        </Pressable>
      </View>
      <Segmented
        dense
        value={filter}
        onChange={setFilter}
        options={[
          { id: 'all', label: `All ${counts.all}` },
          { id: 'trackers', label: `Trackers ${counts.trackers}` },
          ...(b.available ? [{ id: 'needs' as const, label: `Not blocked ${counts.needs}` }] : []),
          { id: 'blocked', label: `Blocked ${counts.blocked}` },
        ]}
      />
      <View style={styles.bar}>
        <Text style={[TYPE.footnote, { color: c.muted }]}>Sort</Text>
        <Segmented dense value={sort} onChange={setSort} options={[{ id: 'hits', label: 'Lookups' }, { id: 'last', label: 'Last seen' }, { id: 'first', label: 'First seen' }, { id: 'name', label: 'Name' }]} />
      </View>
      {b.error ? <Text style={[TYPE.footnote, { color: c.danger }]}>{b.error}</Text> : null}
    </>
  );

  return (
    <View style={{ flex: 1 }}>
      <SoftListScreen
        title="Domains"
        subtitle={<DeviceLine status={status[0]} tone={status[1]} />}
        header={header}
        data={rows}
        keyExtractor={(r) => r.domain}
        refreshControl={<Refresh />}
        renderItem={({ item, index }) => (
          <View style={[styles.cell, { backgroundColor: c.surface, borderColor: c.separator }, index === 0 && styles.first, index === rows.length - 1 && styles.last, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth }]}>
            <DomainLine r={item} onCopied={setCopied} />
          </View>
        )}
        empty={<Card><Text style={[TYPE.body, { color: c.muted }]}>{all.length ? 'Nothing matches. Clear the search or pick All.' : 'No lookups in the last 24 hours.'}</Text></Card>}
        footer={<Text style={[TYPE.footnote, { color: c.muted }]}>{`${rows.length} of ${all.length} domains · last 24 hours · first–last seen in local time. Long-press to copy.`}</Text>}
      />
      <Copied domain={copied} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  export: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, minHeight: 40, justifyContent: 'center' },
  cell: { overflow: 'hidden' },
  first: { borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  last: { borderBottomLeftRadius: 12, borderBottomRightRadius: 12 },
});
