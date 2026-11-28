import { type SFSymbol, SymbolView } from 'expo-symbols';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { sourceName } from '../../capture';
import { DEMO_LABEL } from '../../mocks';
import { useTheme } from '../../theme';
import type { Contact, Summary } from '../../types';
import { useBlocking } from '../blocking';
import { type NotReadyState, notReadyCopy, Refresh } from '../common';
import { categoryLabel, noticeFor, sourceTitle, timeAgo, trackerHours } from '../data';
import { useShownDevice } from '../device';
import { useData, useSource } from '../live';
import { usePrefs } from '../prefs';
import { Card } from './Card';
import { DotMatrix } from './DotMatrix';
import { HeroCard } from './HeroCard';
import { ListCard, ListRow, Pill, SectionHeader, SoftButton, type Tone } from './parts';
import { SoftScreen } from './Screen';

export const CATEGORY_ICON: Record<string, { icon: SFSymbol; glyph: string }> = {
  ads: { icon: 'megaphone.fill', glyph: 'A' },
  analytics: { icon: 'chart.bar.fill', glyph: 'M' },
  social: { icon: 'person.2.fill', glyph: 'S' },
  fingerprinting: { icon: 'touchid', glyph: 'F' },
};
export const iconFor = (category: string) => CATEGORY_ICON[category] ?? { icon: 'circle.fill' as SFSymbol, glyph: '•' };
export const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const openCompany = (name: string) => router.push({ pathname: '/company/[name]', params: { name } });

/** Device + monitoring status under the title. */
export function DeviceLine({ status, tone }: { status: string; tone: Tone }) {
  const t = useTheme();
  const device = useShownDevice();
  return (
    <View style={styles.deviceLine}>
      <SymbolView name={device.self ? 'iphone' : device.name === 'Demo data' ? 'theatermasks.fill' : device.name === 'NextDNS profile' ? 'network' : 'desktopcomputer'} size={17} tintColor={t.colors.text} />
      <Text style={[styles.device, { color: t.colors.text }]} numberOfLines={1}>{device.name}</Text>
      <Pill label={status} tone={tone} />
    </View>
  );
}

export function SoftHome() {
  const { state, reloadIfStale } = useData();
  useFocusEffect(useCallback(() => reloadIfStale(), [reloadIfStale]));
  const { demo } = usePrefs();
  const status: [string, Tone] =
    state.kind === 'needs-setup' ? ['Not set up', 'neutral']
    : demo ? ['Demo data', 'neutral']
    : state.kind === 'error' ? ['Not reachable', 'danger']
    : ['Monitoring on', 'good'];
  const showStart = state.kind === 'needs-setup' || demo;

  return (
    <SoftScreen title="Home" subtitle={<DeviceLine status={status[0]} tone={status[1]} />} refreshControl={<Refresh />}>
      {showStart ? <SoftButton label="Start monitoring" icon="play.fill" primary onPress={() => router.push('/setup')} /> : null}
      {state.kind === 'ready' ? (
        <HomeData summary={state.summary} contacts={state.contacts} demo={state.demo} error={state.error} />
      ) : (
        <HomeNotReady state={state} />
      )}
    </SoftScreen>
  );
}

function HomeData({ summary, contacts, demo, error }: { summary: Summary; contacts: Contact[]; demo: boolean; error?: string }) {
  const t = useTheme();
  const src = useSource();
  const blocking = useBlocking();
  const { trackerRequests: hits, totalRequests: total, companies } = summary;
  // Demo data has fixed times, so its chart ends at the demo "now" instead of the real clock.
  const series = useMemo(() => trackerHours(contacts, demo ? Date.parse(summary.updatedAt) : Date.now()), [contacts, demo, summary.updatedAt]);
  const needsBy = useMemo(() => new Map(blocking.companies.map((co) => [co.company, co.needs])), [blocking.companies]);
  const refused = useMemo(() => contacts.filter((c) => c.status === 'blocked').length, [contacts]);
  const from = demo ? DEMO_LABEL : `Live from ${src && src !== 'demo' ? sourceName(src) : 'monitoring'}`;

  return (
    <>
      <View style={styles.meta}>
        <Text style={[styles.metaText, { color: t.colors.muted }]}>{`${from} · last 24 hours · updated ${timeAgo(summary.updatedAt)}`}</Text>
        {error ? <Text style={[styles.metaText, { color: t.colors.danger }]}>{`Refresh failed: ${error} Showing the last result.`}</Text> : null}
        {blocking.shield ? (
          <Text style={[styles.metaText, { color: blocking.shield.on ? t.colors.good : t.colors.muted }]}>
            {blocking.shield.on ? `Block known trackers is on · ${plural(refused, 'lookup', 'lookups')} refused` : 'Block known trackers is off'}
          </Text>
        ) : null}
      </View>

      <HeroCard
        index={0}
        label="Tracker lookups · last 24 hours"
        value={hits}
        caption={`of ${plural(total, 'lookup', 'lookups')} · ${plural(companies.length, 'company', 'companies')}`}
        series={series}
        highlight={[23]}
      />

      <SectionHeader title="Companies" />
      {companies.length === 0 ? (
        <Card index={1}><Text style={[styles.body, { color: t.colors.muted }]}>No tracker lookups in the last 24 hours.</Text></Card>
      ) : (
        <ListCard index={1}>
          {companies.map((co) => {
            const needs = blocking.available ? needsBy.get(co.company) ?? 0 : 0;
            const { icon, glyph } = iconFor(co.category);
            return (
              <ListRow
                key={co.company}
                title={co.company}
                subtitle={`${categoryLabel(co.category)} · ${plural(co.hits, 'lookup', 'lookups')}`}
                icon={icon}
                glyph={glyph}
                tone={needs > 0 ? 'danger' : 'neutral'}
                right={needs > 0 ? <Pill label={`${needs} not blocked`} tone="danger" dot={false} /> : null}
                a11yExtra={needs > 0 ? `${needs} not blocked` : undefined}
                chevron
                onPress={() => openCompany(co.company)}
              />
            );
          })}
        </ListCard>
      )}

      <Text style={[styles.notice, { color: t.colors.muted }]}>{noticeFor(src)}</Text>
    </>
  );
}

/** Loading / not set up / empty / error. Not set up has no second button: "Start monitoring" is above. */
function HomeNotReady({ state }: { state: NotReadyState }) {
  const t = useTheme();
  const { refresh } = useData();
  const src = useSource();

  if (state.kind === 'loading') {
    return (
      <Card index={0} style={styles.center}>
        <ActivityIndicator color={t.colors.muted} />
        <Text style={[styles.body, styles.centerText, { color: t.colors.muted }]}>
          {`Loading lookups from ${src && src !== 'demo' ? sourceName(src) : 'monitoring'}…`}
        </Text>
      </Card>
    );
  }

  const { title, body } = notReadyCopy(src && src !== 'demo' ? sourceTitle(src) : 'Monitoring')[state.kind];
  return (
    <>
      <Card index={0} style={styles.stateCard}>
        <DotMatrix cols={14} rows={5} dot={5} gap={6} color={state.kind === 'error' ? t.colors.danger : t.colors.text} />
        <Text style={[styles.stateTitle, { color: t.colors.text }]}>{state.kind === 'needs-setup' ? 'See what This phone looks up' : title}</Text>
        <Text style={[styles.body, { color: state.kind === 'error' ? t.colors.text : t.colors.muted }]}>
          {state.kind === 'error' ? state.message
            : state.kind === 'needs-setup' ? 'Start monitoring to see which domains and tracking companies This phone contacts. Demo mode in Settings shows example data.'
            : body}
        </Text>
        {state.kind === 'error' ? <SoftButton label="Try again" icon="arrow.clockwise" primary onPress={() => void refresh()} /> : null}
      </Card>
      <Text style={[styles.notice, { color: t.colors.muted }]}>{noticeFor(src)}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  deviceLine: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  device: { fontSize: 17, fontWeight: '600', flexShrink: 1 },
  meta: { gap: 4 },
  metaText: { fontSize: 13, lineHeight: 18 },
  body: { fontSize: 17, lineHeight: 22 },
  notice: { fontSize: 13, lineHeight: 18 },
  center: { alignItems: 'center', gap: 16, paddingVertical: 32 },
  centerText: { textAlign: 'center' },
  stateCard: { gap: 16, padding: 24 },
  stateTitle: { fontSize: 17, fontWeight: '600' },
});
