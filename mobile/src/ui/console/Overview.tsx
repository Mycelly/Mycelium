import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { useTheme } from '../../theme';
import type { Contact, Summary } from '../../types';
import { DemoBadge, LiveHeader, Refresh } from '../common';
import { byCategory, noticeFor, shortAgo, sourceTitle } from '../data';
import { useSource } from '../live';
import { CNote, consoleStyles, Lbl, Log, LogRow, Pill, Segments, Tiles } from './parts';

const RECENT = 30;
const open = (name: string) => router.push({ pathname: '/company/[name]', params: { name } });

interface Props { summary: Summary; contacts: Contact[]; demo: boolean; error?: string }

export function ConsoleOverview({ summary, contacts, demo, error }: Props) {
  const t = useTheme();
  const c = t.colors;
  const cats = byCategory(contacts);
  const src = useSource();

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.bg }} contentContainerStyle={consoleStyles.content} refreshControl={<Refresh />}>
      <View style={consoleStyles.top}>
        {demo ? <DemoBadge /> : <Pill color={c.accent} border={c.separator}>{`LIVE · ${src === 'mycelium' ? 'MYCELIUM' : 'NEXTDNS'} · 24H`}</Pill>}
      </View>
      {!demo && <LiveHeader updatedAt={summary.updatedAt} error={error} />}

      <Tiles
        items={[
          { n: String(summary.totalRequests), label: 'lookups' },
          { n: String(summary.trackerRequests), label: 'trackers', hi: true },
          { n: String(summary.companies.length), label: 'companies' },
        ]}
      />

      {cats.length > 0 && (
        <>
          <Lbl>Tracker categories</Lbl>
          <Segments items={cats} />
          <Lbl>Companies</Lbl>
          <Log>
            {summary.companies.map((co) => (
              <LogRow key={co.company} ts={String(co.hits)} text={co.company} right={`${co.category} ›`} onPress={() => open(co.company)} />
            ))}
          </Log>
          <View style={consoleStyles.gap} />
        </>
      )}

      <Lbl>{`Recent lookups${contacts.length > RECENT ? ` · last ${RECENT}` : ''}`}</Lbl>
      <Log>
        {contacts.slice(0, RECENT).map((ct, i) => (
          <LogRow
            key={`${ct.timestamp}-${ct.domain}-${i}`}
            ts={`-${shortAgo(ct.timestamp)}`}
            text={ct.domain}
            right={ct.company ?? '—'}
            rightColor={ct.company ? c.accent : c.faint}
            onPress={ct.company ? () => open(ct.company!) : undefined}
          />
        ))}
      </Log>

      <View style={consoleStyles.gap} />
      <Lbl>Live</Lbl>
      <Log>
        <LogRow ts=">" text="tail -f lookups" right="5s ›" onPress={() => router.push('/live')} />
      </Log>

      <View style={consoleStyles.gap} />
      <Lbl>Per app</Lbl>
      <Log>
        <LogRow ts=">" text="import app_privacy_report" right="iPhone ›" onPress={() => router.push('/report')} />
      </Log>

      <CNote>{src && src !== 'demo' ? `Source: ${sourceTitle(src)} logs. ${noticeFor(src)}` : noticeFor(src)}</CNote>
    </ScrollView>
  );
}
