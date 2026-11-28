import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { sourceName } from '../capture';
import { categoryColors, useTheme } from '../theme';
import type { Contact } from '../types';
import { Button, DemoBadge } from './common';
import { categoryLabel, noticeFor } from './data';
import { useSource } from './live';
import { type Feed, useLiveFeed } from './liveFeed';
import { usePrefs } from './prefs';

const clock = (ms: number | string) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export function LiveScreen() {
  const t = useTheme();
  const { feed, start, stop, resume, canRun } = useLiveFeed();
  const src = useSource();

  // Starts by itself; pauses when you leave (list and counts kept) and catches up when you come back.
  useFocusEffect(
    useCallback(() => {
      if (!canRun) return;
      resume();
      return stop;
    }, [canRun, resume, stop]),
  );

  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: t.colors.bg }}
      contentContainerStyle={styles.content}
      data={feed.rows}
      keyExtractor={(c, i) => `${c.timestamp}|${c.domain}|${i}`}
      renderItem={({ item }) => <LookupRow c={item} />}
      ListHeaderComponent={<Header feed={feed} canRun={canRun} start={start} stop={stop} />}
      ListEmptyComponent={feed.running ? <Waiting /> : undefined}
      ListFooterComponent={<Text style={[styles.small, styles.footer, { color: t.colors.muted }]}>{noticeFor(src)}</Text>}
    />
  );
}

interface HeaderProps { feed: Feed; canRun: boolean; start: () => void; stop: () => void }

function Header({ feed, canRun, start, stop }: HeaderProps) {
  const t = useTheme();
  const c = t.colors;
  const isConsole = t.design === 'console';
  const mono = isConsole ? t.fonts.mono : undefined;
  const { demo } = usePrefs();

  if (!canRun) {
    return (
      <View style={styles.intro}>
        <Text style={[styles.h1, { color: c.text, fontFamily: t.fonts.display ?? mono }]}>{isConsole ? '> start monitoring' : 'Start monitoring first'}</Text>
        <Text style={[styles.body, { color: c.muted }]}>Live shows lookups as they happen. Start monitoring once, then come back here.</Text>
        <View style={styles.btns}><Button label="Start monitoring" primary onPress={() => router.push('/setup')} /></View>
      </View>
    );
  }

  return (
    <View>
      {demo || feed.demo ? (
        <View style={styles.badge}><DemoBadge /></View>
      ) : null}
      <Text style={[styles.h1, { color: c.text, fontFamily: t.fonts.display ?? mono, fontWeight: t.design === 'report' ? '400' : '700' }]}>
        {isConsole ? '> live' : 'Lookups as they happen'}
      </Text>
      <Text style={[styles.body, styles.gapS, { color: c.muted }]}>
        Use other apps, then come back. New lookups appear at the top. Trackers are highlighted.
      </Text>

      <Counts feed={feed} />

      <View style={styles.btns}>
        {feed.running ? <Button label="Stop" onPress={stop} /> : <Button label={feed.startedAt ? 'Start again' : 'Start'} primary onPress={start} />}
      </View>
      <Status feed={feed} />
    </View>
  );
}

function Counts({ feed }: { feed: Feed }) {
  const t = useTheme();
  const c = t.colors;
  const since = feed.startedAt ? `since ${clock(feed.startedAt)}` : 'since Start';

  if (t.design === 'report') {
    return (
      <Text style={[styles.sentence, { color: c.text, fontFamily: t.fonts.display }]}>
        <Text style={{ color: c.accent }}>{feed.trackers}</Text>
        {` of ${feed.total} lookups went to trackers ${since}, from `}
        <Text style={{ color: c.accent }}>{feed.companies}</Text>
        {feed.companies === 1 ? ' company.' : ' companies.'}
      </Text>
    );
  }

  const tiles: [string, number][] = [['lookups', feed.total], ['trackers', feed.trackers], ['companies', feed.companies]];
  const isConsole = t.design === 'console';
  return (
    <View>
      <View style={styles.tiles}>
        {tiles.map(([label, n]) => (
          <View key={label} style={[styles.tile, { backgroundColor: c.surface, borderRadius: t.radius }, isConsole && { borderWidth: StyleSheet.hairlineWidth, borderColor: c.separator }]}>
            <Text style={[styles.tileNum, { color: label === 'trackers' && n > 0 ? c.accent : c.text, fontFamily: isConsole ? t.fonts.mono : undefined }]}>{n}</Text>
            <Text style={[styles.small, { color: c.muted, fontFamily: isConsole ? t.fonts.mono : undefined }]}>{label}</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.small, { color: c.muted, fontFamily: isConsole ? t.fonts.mono : undefined }]}>{`Counted ${since}.`}</Text>
    </View>
  );
}

function Status({ feed }: { feed: Feed }) {
  const t = useTheme();
  const c = t.colors;
  const font = t.design === 'console' ? t.fonts.mono : undefined;
  const src = useSource();
  const checks = src === 'demo' ? 'Plays demo lookups' : src ? `Checks ${sourceName(src)}` : 'Checks';
  let text: string;
  let color = c.muted;
  if (feed.error) {
    text = feed.running ? `${feed.error} Trying again in ${feed.retryInSec} s.` : feed.error;
    color = c.danger;
  } else if (feed.running) {
    text = feed.checkedAt ? `Watching. Checks every 5 seconds · last check ${clock(feed.checkedAt)}.` : 'Starting…';
  } else {
    text = feed.startedAt ? 'Stopped.' : `${checks} every 5 seconds while this screen is open.`;
  }
  return <Text style={[styles.small, styles.status, { color, fontFamily: font }]}>{text}</Text>;
}

function Waiting() {
  const t = useTheme();
  return (
    <Text style={[styles.body, styles.waiting, { color: t.colors.muted }]}>
      No new lookups yet. Open another app for a moment, then come back.
    </Text>
  );
}

function LookupRow({ c: ct }: { c: Contact }) {
  const t = useTheme();
  const c = t.colors;
  const tracker = !!ct.company;
  const bar = tracker ? categoryColors[ct.category ?? ''] ?? c.tracker : 'transparent';
  const mono = t.fonts.mono;
  return (
    <View style={[styles.row, { borderBottomColor: c.separator }, tracker && { backgroundColor: c.surface }]}>
      <View style={[styles.bar, { backgroundColor: bar }]} />
      <Text style={[styles.time, { color: c.faint, fontFamily: mono }]}>{clock(ct.timestamp)}</Text>
      <View style={styles.rowText}>
        <Text numberOfLines={1} style={[styles.domain, { color: tracker ? c.text : c.muted, fontFamily: mono, fontWeight: tracker ? '600' : '400' }]}>
          {ct.domain}
        </Text>
        {tracker && (
          <Text style={[styles.small, { color: c.accent }]}>
            {`${ct.company} · ${categoryLabel(ct.category ?? '')}${ct.status === 'blocked' ? ' · blocked' : ''}`}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40 },
  intro: { gap: 12 },
  badge: { marginBottom: 14 },
  h1: { fontSize: 22, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
  gapS: { marginTop: 6, marginBottom: 16 },
  sentence: { fontSize: 24, lineHeight: 30, marginBottom: 4 },
  tiles: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  tile: { flex: 1, paddingHorizontal: 12, paddingVertical: 10 },
  tileNum: { fontSize: 26, fontWeight: '700', fontVariant: ['tabular-nums'] },
  btns: { flexDirection: 'row', gap: 10, marginTop: 14 },
  status: { marginTop: 10, marginBottom: 14 },
  waiting: { paddingVertical: 16 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingRight: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  bar: { width: 3, alignSelf: 'stretch', marginRight: 8, borderRadius: 2 },
  time: { fontSize: 12, width: 72 },
  rowText: { flex: 1, minWidth: 0 },
  domain: { fontSize: 13 },
  footer: { marginTop: 20 },
});
