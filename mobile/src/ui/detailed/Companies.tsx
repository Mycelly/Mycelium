// Detailed Companies: every tracker company with search, category filter and sort.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../theme/Text';

import { DEMO_LABEL } from '../../mocks';
import { useTheme } from '../../theme';
import { SPACE, TYPE } from '../../theme/soft';
import { useBlocking } from '../blocking';
import { Refresh } from '../common';
import { categoryLabel, timeAgo } from '../data';
import { DeviceLine, HomeNotReady, plural, useHomeStatus } from '../soft/Home';
import { Card } from '../soft/Card';
import { SearchField, Segmented, SortMenu } from '../soft/kit';
import { SoftButton } from '../soft/parts';
import { SoftScreen } from '../soft/Screen';
import { CompanyBar } from './Home';

type Filter = 'all' | 'needs' | 'ads' | 'analytics' | 'social' | 'fingerprinting';
type Sort = 'hits' | 'recent' | 'name' | 'needs';

export function DetailedCompanies() {
  const t = useTheme();
  const c = t.colors;
  const { state, status, showStart } = useHomeStatus();
  const b = useBlocking();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('hits');
  const companies = state.kind === 'ready' ? state.summary.companies : [];
  const needsBy = useMemo(() => new Map(b.companies.map((x) => [x.company, x.needs])), [b.companies]);

  const shown = useMemo(() => {
    const query = q.trim().toLowerCase();
    const list = companies.filter((co) => {
      if (filter === 'needs' && !(b.available && (needsBy.get(co.company) ?? 0) > 0)) return false;
      if (filter !== 'all' && filter !== 'needs' && co.category !== filter) return false;
      return !query || co.company.toLowerCase().includes(query) || co.domains.some((d) => d.includes(query));
    });
    const needs = (x: string) => (b.available ? needsBy.get(x) ?? 0 : 0);
    return list.sort((a, z) => (sort === 'name' ? a.company.localeCompare(z.company) : sort === 'recent' ? (a.lastSeen < z.lastSeen ? 1 : -1) : sort === 'needs' ? needs(z.company) - needs(a.company) || z.hits - a.hits : z.hits - a.hits));
  }, [companies, filter, q, sort, b.available, needsBy]);

  const cats = [...new Set(companies.map((co) => co.category))];
  const filters: { id: Filter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: companies.length },
    ...cats.map((x) => ({ id: x as Filter, label: x === 'fingerprinting' ? 'Fingerprint' : categoryLabel(x), count: companies.filter((co) => co.category === x).length })),
  ];
  const sorts: { id: Sort; label: string }[] = [
    { id: 'hits', label: 'Most lookups' },
    ...(b.available ? [{ id: 'needs' as const, label: 'Not blocked first' }] : []),
    { id: 'recent', label: 'Recent' },
    { id: 'name', label: 'A–Z' },
  ];
  const max = Math.max(1, ...companies.map((co) => co.hits));

  return (
    <SoftScreen title="Companies" subtitle={<DeviceLine status={status[0]} tone={status[1]} />} refreshControl={<Refresh />}>
      {showStart ? <SoftButton label="Start monitoring" icon="play.fill" primary onPress={() => router.push('/setup')} /> : null}
      {state.kind !== 'ready' ? (
        <HomeNotReady state={state} />
      ) : (
        <>
          {state.demo ? <Text style={[TYPE.footnote, { color: c.demoText }]}>{DEMO_LABEL}</Text> : null}
          <SearchField value={q} onChange={setQ} placeholder="Search companies or domains" />
          <Segmented value={filter} options={filters} onChange={setFilter} />
          <SortMenu value={sort} onChange={setSort} options={sorts} />
          {shown.length === 0 ? (
            <Card><Text style={[TYPE.body, { color: c.muted }]}>{companies.length === 0 ? 'No tracker lookups in the last 24 hours.' : 'Nothing matches. Clear the search or pick All.'}</Text></Card>
          ) : (
            <Card padded={false}>
              {shown.map((co, i) => (
                <View key={co.company}>
                  {i > 0 ? <View style={[styles.sep, { backgroundColor: c.separator }]} /> : null}
                  <CompanyBar
                    name={co.company}
                    category={co.category}
                    hits={co.hits}
                    max={max}
                    needs={b.available && b.loaded ? needsBy.get(co.company) ?? 0 : 0}
                    sub={`${categoryLabel(co.category)} · ${plural(co.domains.length, 'domain', 'domains')} · last ${timeAgo(co.lastSeen)}`}
                  />
                </View>
              ))}
            </Card>
          )}
          <Text style={[TYPE.footnote, { color: c.muted }]}>{`${plural(shown.length, 'company', 'companies')} shown. Numbers are lookups in the last 24 hours.`}</Text>
        </>
      )}
    </SoftScreen>
  );
}

const styles = StyleSheet.create({
  sortRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: SPACE.m },
});
