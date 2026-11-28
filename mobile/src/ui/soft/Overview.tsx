import type { SFSymbol } from 'expo-symbols';
import { router } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { sourceName } from '../../capture';
import { DEMO_LABEL } from '../../mocks';
import { useTheme } from '../../theme';
import { softTokens } from '../../theme/soft';
import type { Contact, Summary } from '../../types';
import { useBlocking } from '../blocking';
import { type NotReadyState, notReadyCopy, Refresh } from '../common';
import { categoryLabel, noticeFor, sourceTitle, timeAgo, trackerHours } from '../data';
import { useData, useSource } from '../live';
import { Card } from './Card';
import { DotMatrix } from './DotMatrix';
import { HeroCard } from './HeroCard';
import { ListCard, ListRow, Pill, SectionHeader, SoftButton, StatTile } from './parts';

const CATEGORY_ICON: Record<string, { icon: SFSymbol; glyph: string }> = {
  ads: { icon: 'megaphone.fill', glyph: 'A' },
  analytics: { icon: 'chart.bar.fill', glyph: 'M' },
  social: { icon: 'person.2.fill', glyph: 'S' },
  fingerprinting: { icon: 'touchid', glyph: 'F' },
};
const iconFor = (category: string) => CATEGORY_ICON[category] ?? { icon: 'circle.fill' as SFSymbol, glyph: '•' };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const openCompany = (name: string) => router.push({ pathname: '/company/[name]', params: { name } });

/** Soft Overview route body. One ScrollView for every state, so the iOS large title stays. */
export function SoftOverviewScreen() {
  const t = useTheme();
  const { state } = useData();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: t.colors.bg }}
      contentContainerStyle={styles.content}
      refreshControl={<Refresh />}
    >
      {state.kind === 'ready' ? (
        <SoftOverview summary={state.summary} contacts={state.contacts} demo={state.demo} error={state.error} />
      ) : (
        <SoftNotReady state={state} />
      )}
    </ScrollView>
  );
}

function DemoPill() {
  const t = useTheme();
  return (
    <View style={[styles.demo, { backgroundColor: t.colors.demoBg }]}>
      <Text style={[styles.demoText, { color: t.colors.demoText }]}>{DEMO_LABEL}</Text>
    </View>
  );
}

function StatusLine({ updatedAt, demo, error }: { updatedAt: string; demo: boolean; error?: string }) {
  const t = useTheme();
  const src = useSource();
  const from = demo || !src || src === 'demo' ? 'Demo data' : `Live from ${sourceName(src)}`;
  return (
    <View style={styles.status}>
      {demo ? <DemoPill /> : null}
      <Text style={[styles.statusText, { color: t.colors.muted }]}>{`${from} · last 24 hours · updated ${timeAgo(updatedAt)}`}</Text>
      {error ? <Text style={[styles.statusText, { color: t.colors.danger }]}>{`Refresh failed: ${error} Showing the last result.`}</Text> : null}
    </View>
  );
}

function NeedsBlockingCard({ index }: { index: number }) {
  const t = useTheme();
  const b = useBlocking();
  const top = b.companies.filter((co) => co.needs > 0).slice(0, 3);

  return (
    <Card index={index} padded={false}>
      <View style={styles.cardHead}>
        <View style={styles.flex}>
          <Text style={[styles.cardTitle, { color: t.colors.text }]}>Needs blocking</Text>
          <Text style={[styles.cardSub, { color: t.colors.muted }]}>
            {b.needsDomains === 0
              ? 'Every tracker domain seen is blocked.'
              : `${plural(b.needsDomains, 'tracker domain', 'tracker domains')} from ${plural(b.needsCompanies, 'company', 'companies')} not blocked yet.`}
          </Text>
        </View>
        {b.needsDomains === 0 ? <Pill label="All blocked" tone="good" /> : <Pill label={String(b.needsDomains)} tone="danger" />}
      </View>
      {top.map((co) => (
        <View key={co.company}>
          <View style={[styles.sep, { backgroundColor: t.colors.separator }]} />
          <ListRow
            title={co.company}
            subtitle={`${co.needs} of ${plural(co.domains, 'domain', 'domains')} not blocked`}
            icon="exclamationmark.shield.fill"
            glyph="!"
            tone="danger"
            chevron
            onPress={() => openCompany(co.company)}
          />
        </View>
      ))}
      <Text style={[styles.cardFoot, { color: t.colors.muted }]}>{b.available ? 'Open a company to block its domains.' : b.reason}</Text>
    </Card>
  );
}

function SoftOverview({ summary, contacts, demo, error }: { summary: Summary; contacts: Contact[]; demo: boolean; error?: string }) {
  const t = useTheme();
  const b = useBlocking();
  const src = useSource();
  const { trackerRequests: hits, totalRequests: total, companies } = summary;
  // Demo data has fixed times, so its chart ends at the demo "now" instead of the real clock.
  const end = demo ? Date.parse(summary.updatedAt) : Date.now();
  const series = trackerHours(contacts, end);
  const blocked = b.domains.filter((d) => d.status === 'blocked' || d.status === 'yours').length;
  const needsBy = new Map(b.companies.map((co) => [co.company, co.needs]));

  return (
    <>
      <StatusLine updatedAt={summary.updatedAt} demo={demo} error={error} />

      <HeroCard
        index={0}
        label="Tracker lookups · last 24 h"
        value={hits}
        caption={`of ${total.toLocaleString()} lookups went to tracking companies`}
        series={series}
        highlight={[23]}
        right={b.needsDomains > 0 ? <Pill label={`${b.needsDomains} need blocking`} tone="danger" /> : <Pill label="All blocked" tone="good" />}
      />

      <View style={styles.tiles}>
        <StatTile index={1} value={companies.length} label="tracker companies" />
        <StatTile index={2} value={blocked} label="domains blocked" tone={blocked > 0 ? 'good' : undefined} />
        <StatTile index={3} value={b.needsDomains} label="need blocking" tone={b.needsDomains > 0 ? 'danger' : 'good'} />
      </View>

      <View style={styles.gap} />
      <NeedsBlockingCard index={4} />

      <SectionHeader title="Companies" />
      {companies.length === 0 ? (
        <Card index={5}><Text style={[styles.cardSub, { color: t.colors.muted }]}>No tracking companies seen yet.</Text></Card>
      ) : (
        <ListCard index={5}>
          {companies.map((co) => {
            const needs = needsBy.get(co.company) ?? 0;
            const { icon, glyph } = iconFor(co.category);
            return (
              <ListRow
                key={co.company}
                title={co.company}
                subtitle={`${categoryLabel(co.category)} · ${plural(co.hits, 'lookup', 'lookups')}`}
                icon={icon}
                glyph={glyph}
                tone={needs > 0 ? 'danger' : 'neutral'}
                right={needs > 0 ? <Pill label={`${needs} open`} tone="danger" dot={false} /> : <Pill label="Blocked" tone="good" dot={false} />}
                chevron
                onPress={() => openCompany(co.company)}
              />
            );
          })}
        </ListCard>
      )}

      <Text style={[styles.notice, { color: t.colors.muted }]}>
        {src && src !== 'demo' ? `${sourceTitle(src)}: ${noticeFor(src)}` : noticeFor(src)}
      </Text>
    </>
  );
}

/** Loading / setup / empty / error in Soft style. */
function SoftNotReady({ state }: { state: NotReadyState }) {
  const t = useTheme();
  const k = softTokens(t.dark);
  const { refresh } = useData();
  const src = useSource();

  if (state.kind === 'loading') {
    return (
      <Card index={0} style={styles.center}>
        <ActivityIndicator color={t.colors.muted} />
        <Text style={[styles.cardSub, styles.centerText, { color: t.colors.muted }]}>
          {`Loading lookups from ${src && src !== 'demo' ? sourceName(src) : 'live capture'}…`}
        </Text>
      </Card>
    );
  }

  const { title, body } = notReadyCopy(src && src !== 'demo' ? sourceTitle(src) : 'Live capture')[state.kind];
  return (
    <>
      <Card index={0}>
        <View style={styles.dots}><DotMatrix cols={14} rows={6} dot={5} gap={6} color={state.kind === 'error' ? t.colors.danger : t.colors.text} /></View>
        <Text style={[styles.stateTitle, { color: t.colors.text }]}>{title}</Text>
        <Text style={[styles.stateBody, { color: state.kind === 'error' ? t.colors.text : t.colors.muted }]}>
          {state.kind === 'error' ? state.message : body}
        </Text>
        <View style={styles.btns}>
          {state.kind === 'error' ? <SoftButton label="Try again" primary onPress={() => void refresh()} /> : null}
          {state.kind === 'needs-setup' ? <SoftButton label="Set up live capture" primary onPress={() => router.push('/setup')} /> : null}
          <SoftButton label="Open Settings" primary={state.kind === 'empty'} onPress={() => router.push('/settings')} />
        </View>
      </Card>
      {state.kind !== 'needs-setup' ? <Text style={[styles.notice, { color: t.colors.muted }]}>{noticeFor(src)}</Text> : null}
      <View style={{ height: k.space.xl }} />
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 48 },
  status: { gap: 6, marginBottom: 16, paddingHorizontal: 4 },
  statusText: { fontSize: 13, lineHeight: 18 },
  demo: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  demoText: { fontSize: 12, fontWeight: '600' },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 12 },
  gap: { height: 12 },
  flex: { flex: 1 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 20, paddingBottom: 16 },
  cardTitle: { fontSize: 18, fontWeight: '700', letterSpacing: -0.2 },
  cardSub: { fontSize: 14, lineHeight: 19, marginTop: 3 },
  cardFoot: { fontSize: 13, lineHeight: 18, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18 },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 66 },
  notice: { fontSize: 13, lineHeight: 18, marginTop: 24, paddingHorizontal: 4 },
  center: { alignItems: 'center', gap: 12, paddingVertical: 36 },
  centerText: { textAlign: 'center' },
  dots: { marginBottom: 18 },
  stateTitle: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  stateBody: { fontSize: 15, lineHeight: 21, marginTop: 6 },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 18 },
});
