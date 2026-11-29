// Pro Log: live lookups as a dense, searchable, filterable list (virtualised). Long-press copies a domain.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { HOTSPOT_NOTICE } from '../../capture';
import { DEMO_LABEL } from '../../mocks';
import { useTheme } from '../../theme';
import { SPACE, TYPE } from '../../theme/soft';
import type { Contact } from '../../types';
import { noticeFor } from '../data';
import { useSource } from '../live';
import { useLiveFeed } from '../liveFeed';
import { filterLive, type LiveFilter } from '../model';
import { Card } from '../soft/Card';
import { DeviceLine } from '../soft/Home';
import { copyText, SearchField, Segmented, useToast } from '../soft/kit';
import { SoftButton } from '../soft/parts';
import { SoftListScreen, SoftScreen } from '../soft/Screen';
import { Copied, StatGrid } from './parts';

const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export function ProLog() {
  const t = useTheme();
  const c = t.colors;
  const src = useSource();
  const { feed, stop, resume, canRun } = useLiveFeed();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<LiveFilter>('all');
  const [copied, setCopied] = useToast();

  useFocusEffect(
    useCallback(() => {
      if (!canRun) return;
      resume();
      return stop;
    }, [canRun, resume, stop]),
  );
  const rows = useMemo(() => filterLive(feed.rows, filter, q), [feed.rows, filter, q]);

  if (!canRun) {
    return (
      <SoftScreen title="Log" subtitle={<DeviceLine status="Not set up" tone="neutral" />}>
        <Card style={{ gap: SPACE.m, padding: SPACE.l }}>
          <Text style={[TYPE.body, { color: c.muted }]}>The log polls every 5 seconds while this tab is open. Start monitoring first.</Text>
          <SoftButton label="Start monitoring" icon="play.fill" primary onPress={() => router.push('/setup')} />
        </Card>
      </SoftScreen>
    );
  }

  const status: [string, 'good' | 'danger' | 'neutral'] = feed.error ? ['Not reachable', 'danger'] : feed.running ? ['Watching', 'good'] : ['Paused', 'neutral'];
  const blocked = feed.rows.filter((r) => r.status === 'blocked').length;
  const header = (
    <>
      {feed.demo ? <Text style={[TYPE.footnote, { color: c.demoText }]}>{DEMO_LABEL}</Text> : null}
      <Text style={[TYPE.footnote, { color: feed.error ? c.danger : c.muted, fontFamily: t.fonts.mono }]}>
        {feed.error ? `${feed.error}${feed.running ? ` Retry in ${feed.retryInSec} s.` : ''}` : `poll 5 s · since ${feed.startedAt ? clock(new Date(feed.startedAt).toISOString()) : '–'} · last ${feed.checkedAt ? clock(new Date(feed.checkedAt).toISOString()) : '–'}`}
      </Text>
      <StatGrid items={[{ label: 'lookups', value: feed.total }, { label: 'tracker', value: feed.trackers, tone: feed.trackers ? 'danger' : undefined }, { label: 'companies', value: feed.companies }]} />
      <SearchField value={q} onChange={setQ} placeholder="Filter domain or company" />
      <View style={styles.bar}>
        <View style={{ flex: 1 }}>
          <Segmented dense value={filter} onChange={setFilter} options={[{ id: 'all', label: `All ${feed.rows.length}` }, { id: 'trackers', label: `Trackers ${feed.rows.filter((r) => r.company).length}` }, { id: 'blocked', label: `Refused ${blocked}` }]} />
        </View>
        <Pressable accessibilityRole="button" onPress={feed.running ? stop : resume} hitSlop={8} style={({ pressed }) => [styles.pause, { borderColor: c.separator, opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[TYPE.footnote, { color: c.accent, fontWeight: '600' }]}>{feed.running ? 'Pause' : 'Resume'}</Text>
        </Pressable>
      </View>
    </>
  );

  return (
    <View style={{ flex: 1 }}>
      <SoftListScreen
        title="Log"
        subtitle={<DeviceLine status={status[0]} tone={status[1]} />}
        header={header}
        data={rows}
        keyExtractor={(r) => `${r.timestamp}|${r.domain}|${r.status}`}
        renderItem={({ item, index }) => <LogRow c={item} first={index === 0} last={index === rows.length - 1} onCopied={setCopied} />}
        empty={<Card><Text style={[TYPE.body, { color: c.muted }]}>{feed.rows.length ? 'Nothing matches the filter.' : 'No new lookups yet. Use another app, then come back.'}</Text></Card>}
        footer={
          <>
            <Text style={[TYPE.footnote, { color: c.muted }]}>Newest first, last 200 kept. Long-press to copy. DNS does not say which app made a lookup.</Text>
            {src === 'mycelium' && !feed.demo ? <Text style={[TYPE.footnote, { color: c.muted }]}>{HOTSPOT_NOTICE}</Text> : null}
            <Text style={[TYPE.footnote, { color: c.muted }]}>{noticeFor(src)}</Text>
          </>
        }
      />
      <Copied domain={copied} />
    </View>
  );
}

function LogRow({ c, first, last, onCopied }: { c: Contact; first: boolean; last: boolean; onCopied: (d: string) => void }) {
  const t = useTheme();
  const k = t.colors;
  const blocked = c.status === 'blocked';
  return (
    <Pressable
      onLongPress={() => void copyText(c.domain).then(() => onCopied(c.domain))}
      delayLongPress={350}
      accessibilityLabel={`${clock(c.timestamp)}, ${c.domain}${c.company ? `, ${c.company}` : ''}${blocked ? ', refused' : ''}`}
      accessibilityHint="Long-press to copy the domain"
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? k.separator : k.surface, borderColor: k.separator },
        first && styles.first,
        last && styles.last,
        !first && { borderTopWidth: StyleSheet.hairlineWidth },
      ]}
    >
      <Text style={[styles.time, { color: k.muted, fontFamily: t.fonts.mono }]}>{clock(c.timestamp)}</Text>
      <View style={[styles.flag, { backgroundColor: blocked ? k.good : c.company ? k.danger : 'transparent' }]} />
      <View style={styles.main}>
        <Text style={[TYPE.mono, { color: c.company ? k.text : k.muted, fontFamily: t.fonts.mono }]} numberOfLines={1} ellipsizeMode="middle">{c.domain}</Text>
        {c.company || blocked ? (
          <Text style={[styles.sub, { color: blocked ? k.good : k.muted, fontFamily: t.fonts.mono }]} numberOfLines={1}>
            {[c.company, c.category, blocked ? 'refused' : null].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  pause: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, minHeight: 30, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 6, minHeight: 40 },
  first: { borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  last: { borderBottomLeftRadius: 12, borderBottomRightRadius: 12 },
  time: { fontSize: 11, width: 64 },
  flag: { width: 3, alignSelf: 'stretch', borderRadius: 2 },
  main: { flex: 1, minWidth: 0 },
  sub: { fontSize: 11, lineHeight: 14 },
});
