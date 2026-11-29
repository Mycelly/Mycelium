import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { HOTSPOT_NOTICE } from '../../capture';
import { DEMO_LABEL } from '../../mocks';
import { useTheme } from '../../theme';
import type { Contact } from '../../types';
import { noticeFor } from '../data';
import { filterLive, type LiveFilter } from '../model';
import { useSource } from '../live';
import { useLiveFeed } from '../liveFeed';
import { Card } from './Card';
import { DeviceLine } from './Home';
import { Segmented } from './kit';
import { enter, listLayout } from './motion';
import { SymbolView } from 'expo-symbols';

import { Pill, SoftButton, StatTile, useLargeText } from './parts';
import { SoftScreen } from './Screen';

const SHOWN = 50;
const clock = (ms: number | string) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Starts by itself when the tab opens, pauses when you leave, and catches up (list and counts kept) on return. */
export function SoftLive() {
  const t = useTheme();
  const src = useSource();
  const { feed, stop, resume, canRun } = useLiveFeed();
  const large = useLargeText();
  const [filter, setFilter] = useState<LiveFilter>('all');
  const rows = useMemo(() => filterLive(feed.rows, filter), [feed.rows, filter]);

  useFocusEffect(
    useCallback(() => {
      if (!canRun) return;
      resume();
      return stop;
    }, [canRun, resume, stop]),
  );

  if (!canRun) {
    return (
      <SoftScreen title="Activity" subtitle={<DeviceLine status="Not set up" tone="neutral" />}>
        <Card index={0} style={styles.stateCard}>
          <Text style={[styles.stateTitle, { color: t.colors.text }]}>See lookups as they happen</Text>
          <Text style={[styles.body, { color: t.colors.muted }]}>Live checks every 5 seconds while this tab is open. Start monitoring once, then come back here.</Text>
          <SoftButton label="Start monitoring" icon="play.fill" primary onPress={() => router.push('/setup')} />
        </Card>
      </SoftScreen>
    );
  }

  const status: [string, 'good' | 'danger' | 'neutral'] = feed.error ? ['Not reachable', 'danger'] : feed.running ? ['Watching', 'good'] : ['Paused', 'neutral'];
  let line: string;
  if (feed.error) line = feed.running ? `${feed.error} Trying again in ${feed.retryInSec} s.` : feed.error;
  else if (feed.running) line = feed.checkedAt ? `Checks every 5 seconds · last check ${clock(feed.checkedAt)}` : 'Starting…';
  else line = 'Paused. The list is kept.';

  return (
    <SoftScreen title="Activity" subtitle={<DeviceLine status={status[0]} tone={status[1]} />}>
      <View style={styles.meta}>
        {feed.demo ? <Text style={[styles.metaText, { color: t.colors.demoText }]}>{DEMO_LABEL}</Text> : null}
        <Text style={[styles.metaText, { color: feed.error ? t.colors.danger : t.colors.muted }]}>{line}</Text>
        {src === 'mycelium' && !feed.demo ? <Text style={[styles.metaText, { color: t.colors.muted }]}>{HOTSPOT_NOTICE}</Text> : null}
      </View>

      <View style={[styles.tiles, large && styles.tilesLarge]}>
        <StatTile index={0} value={feed.total} label="lookups" />
        <StatTile index={1} value={feed.trackers} label="tracker lookups" tone={feed.trackers > 0 ? 'danger' : undefined} />
        <StatTile index={2} value={feed.companies} label="companies" />
      </View>
      <Text style={[styles.metaText, { color: t.colors.muted }]}>
        {feed.startedAt ? `Counted since ${clock(feed.startedAt)}.` : 'Counts start when Live opens.'}
      </Text>

      <Segmented
        value={filter}
        onChange={setFilter}
        options={[
          { id: 'all', label: `All ${feed.rows.length}` },
          { id: 'trackers', label: `Trackers ${feed.rows.filter((r) => r.company).length}` },
          { id: 'blocked', label: `Refused ${feed.rows.filter((r) => r.status === 'blocked').length}` },
        ]}
      />
      {rows.length === 0 ? (
        <Card index={3}>
          <Text style={[styles.body, { color: t.colors.muted }]}>{feed.rows.length ? 'Nothing in this filter yet.' : 'No new lookups yet. Use another app for a moment, then come back. New lookups appear at the top.'}</Text>
        </Card>
      ) : (
        <Card index={3} padded={false}>
          {rows.slice(0, SHOWN).map((c, i) => (
            <Animated.View key={`${c.timestamp}|${c.domain}|${c.status}`} entering={i === 0 ? enter(0) : undefined} layout={listLayout}>
              {i > 0 ? <View style={[styles.sep, { backgroundColor: t.colors.separator }]} /> : null}
              <LookupRow c={c} />
            </Animated.View>
          ))}
        </Card>
      )}
      {rows.length > SHOWN ? <Text style={[styles.metaText, { color: t.colors.muted }]}>{`Showing the newest ${SHOWN}.`}</Text> : null}

      <SoftButton label={feed.running ? 'Pause' : 'Resume'} icon={feed.running ? 'pause.fill' : 'play.fill'} onPress={feed.running ? stop : resume} />
      <Text style={[styles.notice, { color: t.colors.muted }]}>{noticeFor(src)}</Text>
    </SoftScreen>
  );
}

function LookupRow({ c }: { c: Contact }) {
  const t = useTheme();
  const tracker = !!c.company;
  const large = useLargeText();
  const label = `${clock(c.timestamp)}, ${c.domain}${tracker ? `, tracker: ${c.company}` : ''}${c.status === 'blocked' ? ', blocked' : ''}`;
  return (
    <View style={[styles.row, large && styles.rowLarge]} accessible accessibilityLabel={label}>
      <SymbolView name={tracker ? 'exclamationmark.shield.fill' : 'globe'} size={17} tintColor={tracker ? t.colors.danger : t.colors.faint} style={styles.rowIcon} />
      <Text style={[styles.time, { color: t.colors.faint, fontFamily: t.fonts.mono }]}>{clock(c.timestamp)}</Text>
      <View style={styles.rowText}>
        <Text numberOfLines={1} style={[styles.domain, { color: tracker ? t.colors.text : t.colors.muted, fontFamily: t.fonts.mono, fontWeight: tracker ? '600' : '400' }]}>
          {c.domain}
        </Text>
        <View style={styles.pills}>
          {tracker ? <Pill label={c.company!} tone="danger" /> : null}
          {c.status === 'blocked' ? <Pill label="Blocked" tone="good" /> : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  meta: { gap: 4 },
  metaText: { fontSize: 13, lineHeight: 18 },
  tiles: { flexDirection: 'row', gap: 8 },
  tilesLarge: { flexDirection: 'column' },
  body: { fontSize: 17, lineHeight: 22 },
  notice: { fontSize: 13, lineHeight: 18 },
  stateCard: { gap: 16, padding: 24 },
  stateTitle: { fontSize: 17, fontWeight: '600' },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 49 },
  rowIcon: { width: 17, height: 17, marginTop: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, paddingHorizontal: 16, paddingVertical: 8, minHeight: 48 },
  rowLarge: { flexDirection: 'column', gap: 4 },
  time: { fontSize: 13, marginTop: 2 },
  rowText: { flex: 1, minWidth: 0, gap: 4 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  domain: { fontSize: 13 },
});
