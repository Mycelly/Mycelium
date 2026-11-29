// Pro Overview: small title, hairline table, numbers and domains in mono. Key counts, lookups per hour,
// insights from the last 24 hours (each opens its list), one protection summary, top tracker domains.
import { router } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../theme/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sourceName } from '../../capture';
import { DEMO_LABEL } from '../../mocks';
import { useTheme } from '../../theme';
import type { Contact, Summary } from '../../types';
import { useBlocking } from '../blocking';
import { Refresh } from '../common';
import { categoryLabel, timeAgo } from '../data';
import { HourChart, HourLegend, STACK } from '../HourChart';
import { useSource } from '../live';
import { domainTable, hourLabel, hourRanges, hourSlots, insights, num, protectionParts, sortRows, trackerShare } from '../model';
import { DeviceLine, HomeNotReady, openCompany, useHomeStatus } from '../soft/Home';
import { useToast } from '../soft/kit';
import { SoftButton } from '../soft/parts';
import { useTabBarSpace, useTabScrollRef } from '../soft/Screen';
import { Copied, DomainLine } from './parts';
import { InfoNote } from '../soft/InfoNote';
import { BrainCard } from '../soft/BrainCard';
import { DeviceSwitch } from '../DeviceSwitch';

export function ProOverview() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = useTabBarSpace();
  const { state, status, showStart } = useHomeStatus();
  const [copied, setCopied] = useToast();
  const ref = useTabScrollRef<typeof ScrollView>();
  return (
    <View style={{ flex: 1, backgroundColor: t.colors.bg }}>
      <ScrollView ref={ref} contentContainerStyle={[styles.page, { paddingTop: insets.top + 12, paddingBottom: bottom }]} refreshControl={<Refresh />}>
        <Text style={[styles.title, { color: t.colors.text }]} accessibilityRole="header" maxFontSizeMultiplier={1.4}>Overview</Text>
        <DeviceLine status={status[0]} tone={status[1]} />
        {showStart ? <SoftButton label="Start monitoring" icon="play.fill" primary onPress={() => router.push('/setup')} /> : null}
        <DeviceSwitch />
        {state.kind === 'ready' ? <Ready summary={state.summary} contacts={state.contacts} demo={state.demo} error={state.error} onCopied={setCopied} /> : <HomeNotReady state={state} />}
      </ScrollView>
      <Copied domain={copied} />
    </View>
  );
}

const domainsTab = (params: { filter?: string; q?: string; from?: string }) => router.navigate({ pathname: '/companies', params });

function Ready({ summary, contacts, demo, error, onCopied }: { summary: Summary; contacts: Contact[]; demo: boolean; error?: string; onCopied: (d: string) => void }) {
  const t = useTheme();
  const c = t.colors;
  const src = useSource();
  const b = useBlocking();
  const [selected, setSelected] = useState<number | null>(null);
  const [marked, setMarked] = useState<number[]>([]);
  const end = demo ? Date.parse(summary.updatedAt) : Date.now();
  const slots = useMemo(() => hourSlots(contacts, end), [contacts, end]);
  const ins = useMemo(() => insights(contacts, slots), [contacts, slots]);
  const rows = useMemo(() => domainTable(contacts, b.domains, new Set(b.list)), [contacts, b.domains, b.list]);
  const top = useMemo(() => sortRows(rows.filter((r) => r.company), 'hits').slice(0, 8), [rows]);
  const { trackerRequests: hits, totalRequests: total } = summary;
  const from = demo ? DEMO_LABEL : `${src && src !== 'demo' ? capital(sourceName(src).replace(/^the /, '')) : 'Monitoring'} · last 24 hours · updated ${timeAgo(summary.updatedAt)}`;
  const mono = { fontVariant: ['tabular-nums' as const], color: c.text };
  const sel = selected === null ? null : slots[selected];
  const protection = protectionParts({ available: b.available, loaded: b.loaded, reason: b.reason, shield: b.shield, needs: b.needsDomains, list: b.list.length });

  return (
    <>
      <Text style={[styles.meta, { color: demo ? c.text : c.muted }]}>{from}</Text>
      {error ? <Text style={[styles.meta, { color: c.danger }]}>{`Refresh failed: ${error} Showing the last result.`}</Text> : null}

      <View style={[styles.keys, { borderColor: c.separator }]}>
        <Key label="lookups" value={num(total)} />
        <Key label="tracker lookups" value={num(hits)} sub={`${trackerShare(hits, total)}% of lookups`} border />
        <Key label="companies" value={num(summary.companies.length)} border />
        <Key label="domains" value={num(rows.length)} border />
      </View>

      <Section title="Lookups per hour">
        <Text style={[styles.meta, { color: c.muted }]}>
          {sel ? (
            <>
              <Text style={mono}>{`${hourLabel(sel.hour)}–${hourLabel((sel.hour + 1) % 24)}`}</Text>
              {sel.total === 0 ? ' · no lookups recorded' : ' · '}
              {sel.total > 0 ? <><Text style={mono}>{num(sel.total)}</Text>{' lookups, '}<Text style={mono}>{num(sel.trackers)}</Text>{' tracker'}</> : null}
              {sel.trackers > 0 ? `: ${STACK.filter((k) => sel.byCategory[k]).map((k) => `${categoryLabel(k).toLowerCase()} ${num(sel.byCategory[k])}`).join(', ')}` : ''}
              {sel.refused > 0 ? <>{' · '}<Text style={{ color: c.good, fontVariant: ['tabular-nums'] }}>{num(sel.refused)}</Text>{' refused'}</> : null}
            </>
          ) : marked.length ? (
            `Marked: hours with no lookups recorded. Tap a bar for that hour.`
          ) : (
            'Tap a bar for that hour.'
          )}
        </Text>
        <HourChart slots={slots} selected={selected} onSelect={(i) => { setSelected(i); setMarked([]); }} marked={marked} />
        <HourLegend slots={slots} />
        {sel && sel.total > 0 ? (
          <Link label="Domains in this hour" onPress={() => domainsTab({ from: String(sel.start) })} />
        ) : null}
      </Section>

      <Section title="Last 24 hours">
        {ins.trackers === 0 ? (
          <Text style={[styles.body, { color: c.muted }]}>No tracker lookups in the last 24 hours.</Text>
        ) : (
          <>
            <Row label="Tracker lookups refused" onPress={() => domainsTab({ filter: 'trackers' })}>
              <Text style={[styles.value, { color: c.muted }]}>
                <Text style={{ fontVariant: ['tabular-nums'], color: c.good }}>{num(ins.refused)}</Text>
                {` of `}
                <Text style={mono}>{num(ins.trackers)}</Text>
                {` (${ins.refusedPct}%) · `}
                <Text style={{ fontVariant: ['tabular-nums'], color: c.danger }}>{num(ins.through)}</Text>
                {' got through'}
              </Text>
            </Row>
            {ins.topCompany ? (
              <Row label="Top company" onPress={() => openCompany(ins.topCompany!.company)}>
                <Text style={[styles.value, { color: c.muted }]}>
                  <Text style={{ color: c.text }}>{ins.topCompany.company}</Text>
                  {' · '}
                  <Text style={mono}>{`${ins.topCompany.pct}%`}</Text>
                  {' of tracker lookups ('}
                  <Text style={mono}>{num(ins.topCompany.hits)}</Text>
                  {')'}
                </Text>
              </Row>
            ) : null}
            {ins.topDomain ? (
              <Row label="Top tracker domain" onPress={() => domainsTab({ q: ins.topDomain!.domain, filter: 'all' })}>
                <Text style={[styles.value, { color: c.muted }]}>
                  <Text style={{ color: c.text, fontFamily: t.fonts.mono }}>{ins.topDomain.domain}</Text>
                  {` · ${ins.topDomain.company} · `}
                  <Text style={mono}>{num(ins.topDomain.hits)}</Text>
                  {ins.topDomain.hits === 1 ? ' lookup' : ' lookups'}
                </Text>
              </Row>
            ) : null}
          </>
        )}
        {ins.busiest ? (
          <Row label="Busiest hour" onPress={() => domainsTab({ from: String(ins.busiest!.start) })}>
            <Text style={[styles.value, { color: c.muted }]}>
              <Text style={mono}>{`${hourLabel(ins.busiest.hour)}–${hourLabel((ins.busiest.hour + 1) % 24)}`}</Text>
              {' · '}
              <Text style={mono}>{num(ins.busiest.total)}</Text>
              {' lookups'}
            </Text>
          </Row>
        ) : null}
        {ins.empty.length > 0 ? (
          <Row label="No lookups recorded" onPress={() => { setSelected(null); setMarked(ins.empty); }} hint="Marks these hours on the chart">
            <Text style={[styles.value, { color: c.muted }]}>
              <Text style={mono}>{ins.empty.length}</Text>
              {ins.empty.length === 1 ? ' hour: ' : ' hours: '}
              <Text style={mono}>{hourRanges(slots, ins.empty).join(', ')}</Text>
            </Text>
          </Row>
        ) : null}
      </Section>

      <Section title="Protection">
        <Row label={capital(protection[0])} onPress={b.available ? () => router.push('/blocklist') : undefined}>
          {protection.length > 1 ? <Text style={[styles.value, { color: c.muted }]}>{protection.slice(1).join(' · ')}</Text> : null}
          {b.error ? <Text style={[styles.value, { color: c.danger }]}>{b.error}</Text> : null}
        </Row>
      </Section>

      <Section title="Top tracker domains" action={{ label: 'All domains', onPress: () => domainsTab({ filter: 'all' }) }}>
        {top.length === 0 ? (
          <Text style={[styles.body, { color: c.muted }]}>No tracker lookups in the last 24 hours.</Text>
        ) : (
          top.map((r, i) => (
            <View key={r.domain} style={i > 0 ? [styles.rule, { borderTopColor: c.separator }] : undefined}>
              <DomainLine r={r} onCopied={onCopied} flush />
            </View>
          ))
        )}
      </Section>

      <Text style={[styles.meta, { color: c.muted }]}>Tap a domain for its company; long-press to copy it.</Text>
      <BrainCard contacts={contacts} demo={demo} />
      <InfoNote src={src} />
    </>
  );
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Key({ label, value, sub, border }: { label: string; value: string; sub?: string; border?: boolean }) {
  const t = useTheme();
  const c = t.colors;
  return (
    <View style={[styles.key, border && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: c.separator }]} accessible accessibilityLabel={`${label}: ${value}${sub ? `, ${sub}` : ''}`}>
      <Text style={[styles.keyNum, { color: c.text, fontVariant: ['tabular-nums'] }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>{value}</Text>
      <Text style={[styles.keyLabel, { color: c.muted }]}>{label}</Text>
      {sub ? <Text style={[styles.keyLabel, { color: c.muted }]}>{sub}</Text> : null}
    </View>
  );
}

function Section({ title, action, children }: { title: string; action?: { label: string; onPress: () => void }; children: ReactNode }) {
  const c = useTheme().colors;
  return (
    <View style={[styles.section, { borderTopColor: c.separator }]}>
      <View style={styles.sectionHead}>
        <Text style={[styles.sectionTitle, { color: c.text }]} accessibilityRole="header">{title}</Text>
        {action ? <Link label={action.label} onPress={action.onPress} /> : null}
      </View>
      {children}
    </View>
  );
}

function Row({ label, onPress, hint, children }: { label: string; onPress?: () => void; hint?: string; children?: ReactNode }) {
  const c = useTheme().colors;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityHint={hint}
      style={({ pressed }) => [styles.row, { borderTopColor: c.separator, backgroundColor: pressed ? c.track : 'transparent' }]}
    >
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color: c.text }]}>{label}</Text>
        {children}
      </View>
      {onPress ? <Text style={[styles.chevron, { color: c.faint }]}>›</Text> : null}
    </Pressable>
  );
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useTheme().colors;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={10}>
      {({ pressed }) => <Text style={[styles.link, { color: c.text, opacity: pressed ? 0.5 : 1, textDecorationColor: c.faint }]}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 16, gap: 12 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.3 },
  meta: { fontSize: 13, lineHeight: 18 },
  body: { fontSize: 15, lineHeight: 20, paddingVertical: 8 },
  keys: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, marginTop: 4 },
  key: { flex: 1, paddingVertical: 10, paddingHorizontal: 8, gap: 2 },
  keyNum: { fontSize: 20, lineHeight: 24, fontWeight: '600', fontVariant: ['tabular-nums'] },
  keyLabel: { fontSize: 12, lineHeight: 15 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 10, marginTop: 8 },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  sectionTitle: { fontSize: 15, lineHeight: 20, fontWeight: '600', flexShrink: 1 },
  link: { fontSize: 15, lineHeight: 20, fontWeight: '500', textDecorationLine: 'underline' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, minHeight: 44 },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { fontSize: 15, lineHeight: 20 },
  value: { fontSize: 13, lineHeight: 18 },
  chevron: { fontSize: 20, lineHeight: 20 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth },
});
