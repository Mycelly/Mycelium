import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { dotColor, useTheme } from '../../theme';
import type { Summary } from '../../types';
import { DemoBadge, LiveHeader, Refresh } from '../common';
import { categoryLabel, noticeFor } from '../data';
import { useSource } from '../live';
import { Group, Note, Row, SectionHeader } from './list';

export function NativeOverview({ summary, demo, error }: { summary: Summary; demo: boolean; error?: string }) {
  const t = useTheme();
  const c = t.colors;
  const src = useSource();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.bg }} contentContainerStyle={styles.content} refreshControl={<Refresh />}>
      {demo ? <View style={styles.badge}><DemoBadge /></View> : <LiveHeader updatedAt={summary.updatedAt} error={error} />}
      <View style={styles.stats}>
        <View style={[styles.stat, { backgroundColor: c.surface }]}>
          <Text style={[styles.statNum, { color: c.text }]}>{summary.trackerRequests}</Text>
          <Text style={[styles.statLbl, { color: c.muted }]}>tracker lookups of {summary.totalRequests}</Text>
        </View>
        <View style={[styles.stat, { backgroundColor: c.surface }]}>
          <Text style={[styles.statNum, { color: c.text }]}>{summary.companies.length}</Text>
          <Text style={[styles.statLbl, { color: c.muted }]}>tracking companies</Text>
        </View>
      </View>

      <SectionHeader>Companies</SectionHeader>
      {summary.companies.length === 0 ? (
        <Group><Row title="No trackers seen yet" /></Group>
      ) : (
        <Group>
          {summary.companies.map((co) => (
            <Row
              key={co.company}
              title={co.company}
              subtitle={`${categoryLabel(co.category)}${co.domains.length > 1 ? ` · ${co.domains.length} domains` : ''}`}
              value={String(co.hits)}
              chevron
              left={
                <View style={[styles.dot, { backgroundColor: dotColor(co.company) }]}>
                  <Text style={styles.dotText}>{co.company[0]}</Text>
                </View>
              }
              onPress={() => router.push({ pathname: '/company/[name]', params: { name: co.company } })}
            />
          ))}
        </Group>
      )}
      <Note>{noticeFor(src)}</Note>

      <SectionHeader>Live</SectionHeader>
      <Group>
        <Row title="Watch lookups live" subtitle="New lookups every 5 seconds, trackers highlighted" chevron onPress={() => router.push('/live')} />
      </Group>

      <SectionHeader>Per app</SectionHeader>
      <Group>
        <Row title="Import App Privacy Report" subtitle="iPhone: see which apps contact trackers" chevron onPress={() => router.push('/report')} />
      </Group>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  badge: { marginBottom: 14 },
  stats: { flexDirection: 'row', gap: 10, marginBottom: 22 },
  stat: { flex: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  statNum: { fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
  statLbl: { fontSize: 13, marginTop: 2 },
  dot: { width: 30, height: 30, borderRadius: 8, marginRight: 12, alignItems: 'center', justifyContent: 'center' },
  dotText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
