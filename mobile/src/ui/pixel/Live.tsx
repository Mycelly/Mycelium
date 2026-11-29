import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { HOTSPOT_NOTICE } from '../../capture';
import { DEMO_LABEL } from '../../mocks';
import type { Contact } from '../../types';
import { noticeFor } from '../data';
import { useSource } from '../live';
import { useLiveFeed } from '../liveFeed';
import { PixDeviceLine } from './Home';
import { PixButton, PixList, PixPanel, PixPill, PixScreen, PixTile, usePix } from './kit';

const SHOWN = 50;
const clock = (ms: number | string) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Pixel Live: same feed as Soft (starts on focus, pauses on leave, catches up on return). */
export function PixelLive() {
  const { c, text } = usePix();
  const src = useSource();
  const large = useWindowDimensions().fontScale >= 1.5;
  const { feed, stop, resume, canRun } = useLiveFeed();

  useFocusEffect(
    useCallback(() => {
      if (!canRun) return;
      resume();
      return stop;
    }, [canRun, resume, stop]),
  );

  if (!canRun) {
    return (
      <PixScreen title="Live" subtitle={<PixDeviceLine status="Not set up" tone="neutral" />}>
        <PixPanel>
          <Text style={text(18)}>See lookups as they happen</Text>
          <Text style={text(14, c.muted)}>Live checks every 5 seconds while this tab is open. Start monitoring once, then come back here.</Text>
          <PixButton label="Start monitoring" primary onPress={() => router.push('/setup')} />
        </PixPanel>
      </PixScreen>
    );
  }

  const status: [string, 'good' | 'danger' | 'neutral'] = feed.error ? ['Not reachable', 'danger'] : feed.running ? ['Watching', 'good'] : ['Paused', 'neutral'];
  let line: string;
  if (feed.error) line = feed.running ? `${feed.error} Trying again in ${feed.retryInSec} s.` : feed.error;
  else if (feed.running) line = feed.checkedAt ? `Checks every 5 seconds · last check ${clock(feed.checkedAt)}` : 'Starting…';
  else line = 'Paused. The list is kept.';

  return (
    <PixScreen title="Live" subtitle={<PixDeviceLine status={status[0]} tone={status[1]} />}>
      <View style={styles.meta}>
        {feed.demo ? <Text style={text(13, c.demoText)}>{DEMO_LABEL}</Text> : null}
        <Text style={text(13, feed.error ? c.danger : c.muted)}>{line}</Text>
        {src === 'mycelium' && !feed.demo ? <Text style={text(13, c.muted)}>{HOTSPOT_NOTICE}</Text> : null}
      </View>
      <View style={[styles.tiles, large && styles.col]}>
        <PixTile value={feed.total} label="lookups" />
        <PixTile value={feed.trackers} label="tracker lookups" tone="danger" />
        <PixTile value={feed.companies} label="companies" />
      </View>
      <Text style={text(13, c.muted)}>{feed.startedAt ? `Counted since ${clock(feed.startedAt)}.` : 'Counts start when Live opens.'}</Text>

      {feed.rows.length === 0 ? (
        <PixPanel>
          <Text style={text(14, c.muted)}>No new lookups yet. Use another app for a moment, then come back. New lookups appear at the top.</Text>
        </PixPanel>
      ) : (
        <PixList>
          {feed.rows.slice(0, SHOWN).map((r) => <LookupRow key={`${r.timestamp}|${r.domain}|${r.status}`} c={r} large={large} />)}
        </PixList>
      )}
      {feed.rows.length > SHOWN ? <Text style={text(13, c.muted)}>{`Showing the newest ${SHOWN}.`}</Text> : null}
      <PixButton label={feed.running ? 'Pause' : 'Resume'} onPress={feed.running ? stop : resume} />
      <Text style={text(12, c.muted)}>{noticeFor(src)}</Text>
    </PixScreen>
  );
}

function LookupRow({ c: r, large }: { c: Contact; large: boolean }) {
  const { t, c, text } = usePix();
  const tracker = !!r.company;
  const label = `${clock(r.timestamp)}, ${r.domain}${tracker ? `, tracker: ${r.company}` : ''}${r.status === 'blocked' ? ', blocked' : ''}`;
  return (
    <View style={[styles.row, large && styles.col]} accessible accessibilityLabel={label}>
      <Text style={text(12, c.faint)}>{clock(r.timestamp)}</Text>
      <View style={styles.rowText}>
        <Text numberOfLines={1} style={{ fontFamily: t.fonts.mono, fontSize: 13, color: tracker ? c.text : c.muted, fontWeight: tracker ? '600' : '400' }}>{r.domain}</Text>
        <View style={styles.pills}>
          {tracker ? <PixPill label={r.company!} tone="danger" /> : null}
          {r.status === 'blocked' ? <PixPill label="Blocked" tone="good" /> : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  meta: { gap: 4 },
  tiles: { flexDirection: 'row', gap: 8 },
  col: { flexDirection: 'column' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 14, paddingVertical: 8, minHeight: 48 },
  rowText: { flex: 1, minWidth: 0, gap: 4 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
