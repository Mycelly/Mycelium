import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { useTheme } from '../../theme';
import type { Contact, Summary } from '../../types';
import { DemoBadge, LiveHeader, Refresh } from '../common';
import { byCategory, categoryLabel, noticeFor } from '../data';
import { useSource } from '../live';
import { Aside, Bar, Em, Figures, H3, Hero, Kicker, Line, reportStyles, Sub } from './parts';

interface Props { summary: Summary; contacts: Contact[]; demo: boolean; error?: string }

export function ReportOverview({ summary, contacts, demo, error }: Props) {
  const t = useTheme();
  const src = useSource();
  const { trackerRequests: hits, totalRequests: total, companies } = summary;
  const cats = byCategory(contacts);
  const pct = total ? Math.round((hits / total) * 100) : 0;
  const top = companies[0];

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: t.colors.bg }} contentContainerStyle={reportStyles.content} refreshControl={<Refresh />}>
      <Kicker>{demo ? 'Mycelium · Demo' : 'Mycelium · Last 24 hours'}</Kicker>
      {demo ? <View style={reportStyles.badge}><DemoBadge /></View> : <View style={{ marginTop: 8 }}><LiveHeader updatedAt={summary.updatedAt} error={error} /></View>}

      {hits === 0 ? (
        <Hero>{`None of your ${total} lookups went to known trackers.`}</Hero>
      ) : (
        <Hero>
          <Em>{`${hits} of ${total}`}</Em>
          {' lookups from your phone went to trackers.'}
        </Hero>
      )}
      {top && <Sub>{`${companies.length} ${companies.length === 1 ? 'company' : 'companies'} received them. ${top.company} got the most.`}</Sub>}

      <Figures items={[[String(total), 'lookups'], [`${pct}%`, 'to trackers'], [String(companies.length), 'companies']]} />

      {cats.length > 0 && (
        <>
          <H3 first>By category</H3>
          {cats.map((c) => <Bar key={c.category} label={categoryLabel(c.category)} value={c.hits} max={cats[0].hits} />)}
          <H3>Companies</H3>
          {companies.map((co) => (
            <Line
              key={co.company}
              title={co.company}
              right={`${co.hits} ${co.hits === 1 ? 'lookup' : 'lookups'} ›`}
              onPress={() => router.push({ pathname: '/company/[name]', params: { name: co.company } })}
            />
          ))}
        </>
      )}

      <H3>Live</H3>
      <Line title="Watch lookups live" sub="New lookups every 5 seconds, trackers highlighted" right="›" onPress={() => router.push('/live')} />

      <H3>Per app</H3>
      <Line title="Import App Privacy Report" sub="iPhone: see which apps contact trackers" right="›" onPress={() => router.push('/report')} />

      <Aside>{noticeFor(src)}</Aside>
    </ScrollView>
  );
}
