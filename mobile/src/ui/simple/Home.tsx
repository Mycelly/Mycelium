// Simple Home: one very large number, plain words, a 24-hour chart, top companies, one clear main action.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { DEMO_LABEL } from '../../mocks';
import { useTheme } from '../../theme';
import { SPACE, TYPE } from '../../theme/soft';
import type { Contact, Summary } from '../../types';
import { useBlocking } from '../blocking';
import { Refresh } from '../common';
import { greeting, noticeFor, timeAgo, trackerHours } from '../data';
import { useSource } from '../live';
import { isBlockedStatus, trackerShare } from '../model';
import { Card } from '../soft/Card';
import { HeroCard } from '../soft/HeroCard';
import { BrainCard } from '../soft/BrainCard';
import { DeviceLine, HomeNotReady, iconFor, openCompany, plural, useHomeStatus } from '../soft/Home';
import { ListCard, ListRow, Pill, SoftButton } from '../soft/parts';
import { SoftScreen } from '../soft/Screen';

const TOP = 5;

export function SimpleHome() {
  const { state, status, showStart } = useHomeStatus();
  return (
    <SoftScreen title={greeting()} subtitle={<DeviceLine status={status[0]} tone={status[1]} />} refreshControl={<Refresh />}>
      {showStart ? <SoftButton label="Start monitoring" icon="play.fill" primary onPress={() => router.push('/setup')} /> : null}
      {state.kind === 'ready' ? <Ready summary={state.summary} contacts={state.contacts} demo={state.demo} error={state.error} /> : <HomeNotReady state={state} />}
    </SoftScreen>
  );
}

function Ready({ summary, contacts, demo, error }: { summary: Summary; contacts: Contact[]; demo: boolean; error?: string }) {
  const t = useTheme();
  const c = t.colors;
  const src = useSource();
  const b = useBlocking();
  const [all, setAll] = useState(false);
  const { trackerRequests: hits, totalRequests: total, companies } = summary;
  const series = useMemo(() => trackerHours(contacts, demo ? Date.parse(summary.updatedAt) : Date.now()), [contacts, demo, summary.updatedAt]);
  // Per company: domains that need blocking, and whether every domain is blocked (an Allow exception is neither).
  const byCo = useMemo(() => {
    const m = new Map<string, { needs: number; blocked: number; total: number }>();
    for (const d of b.domains) {
      const x = m.get(d.company) ?? { needs: 0, blocked: 0, total: 0 };
      x.total++;
      if (d.status === 'needs') x.needs++;
      if (isBlockedStatus(d.status)) x.blocked++;
      m.set(d.company, x);
    }
    return m;
  }, [b.domains]);
  const shown = all ? companies : companies.slice(0, TOP);
  const shownBlock = b.available && b.loaded;
  const share = trackerShare(hits, total);

  return (
    <>
      {demo ? <Text style={[TYPE.footnote, { color: c.demoText }]}>{DEMO_LABEL}</Text> : null}
      {error ? <Text style={[TYPE.footnote, { color: c.danger }]}>{`Could not refresh: ${error} Showing the last result.`}</Text> : null}

      <HeroCard
        index={0}
        big
        label="Tracker lookups today"
        value={hits}
        caption={hits === 0 ? 'No tracking companies in the last 24 hours.' : `${share}% of everything This phone looked up went to ${plural(companies.length, 'tracking company', 'tracking companies')}.`}
        series={series}
        highlight={[23]}
        footer={`Last 24 hours · updated ${timeAgo(summary.updatedAt)}`}
      />

      <MainAction />

      {companies.length > 0 ? (
        <>
          <Text style={[TYPE.title, { color: c.text, marginTop: SPACE.s }]} accessibilityRole="header">Who they went to</Text>
          <ListCard index={2}>
            {shown.map((co) => {
              const st = shownBlock ? byCo.get(co.company) : undefined;
              const needs = st?.needs ?? 0;
              const allBlocked = !!st && st.total > 0 && st.blocked === st.total;
              const { icon, glyph } = iconFor(co.category);
              return (
                <ListRow
                  key={co.company}
                  title={co.company}
                  subtitle={plural(co.hits, 'lookup', 'lookups')}
                  icon={icon}
                  glyph={glyph}
                  tone={needs > 0 ? 'danger' : 'neutral'}
                  right={needs > 0 ? <Pill label="Not blocked" tone="danger" dot={false} /> : allBlocked ? <Pill label="Blocked" tone="good" dot={false} /> : null}
                  a11yExtra={needs > 0 ? 'not blocked' : allBlocked ? 'blocked' : undefined}
                  chevron
                  big
                  onPress={() => openCompany(co.company)}
                />
              );
            })}
          </ListCard>
          {companies.length > TOP ? (
            <SoftButton label={all ? 'Show fewer' : `Show all ${companies.length} companies`} onPress={() => setAll((v) => !v)} />
          ) : null}
        </>
      ) : null}

      <BrainCard contacts={contacts} demo={demo} />

      <Text style={[TYPE.footnote, { color: c.muted }]}>{noticeFor(src)}</Text>
    </>
  );
}

/** One clear action: turn on Block known trackers, review what is not blocked, or check one app. Never shown as a block for demo data. */
function MainAction() {
  const t = useTheme();
  const c = t.colors;
  const b = useBlocking();
  const src = useSource();

  if (src === 'demo') {
    return (
      <Card index={1} style={styles.action}>
        <Text style={[TYPE.headline, { color: c.text }]}>This is example data</Text>
        <Text style={[TYPE.body, { color: c.muted }]}>Start monitoring to see your own lookups and block trackers. Demo data never blocks anything.</Text>
      </Card>
    );
  }
  if (b.available && !b.loaded) {
    // Lists not read yet: say nothing rather than "not blocked" for a moment.
    return b.error ? <Card index={1} style={styles.action}><Text style={[TYPE.body, { color: c.danger }]}>{b.error}</Text></Card> : null;
  }
  if (b.shield) {
    if (b.shield.on) {
      return (
        <Card index={1} style={styles.action}>
          <View style={styles.row}>
            <Pill label="On" tone="good" />
            <Text style={[TYPE.headline, { color: c.text, flex: 1 }]}>Block known trackers</Text>
          </View>
          <Text style={[TYPE.body, { color: c.muted }]}>Tracker domains on our list are refused from their next lookup. Apps that are already connected can keep going until they reconnect.</Text>
          {b.error ? <Text style={[TYPE.footnote, { color: c.danger }]}>{b.error}</Text> : null}
        </Card>
      );
    }
    return (
      <Card index={1} style={styles.action}>
        <Text style={[TYPE.headline, { color: c.text }]}>Block known trackers</Text>
        <Text style={[TYPE.body, { color: c.muted }]}>Refuse every tracker domain on our list from its next lookup. You can allow one again on its company page.</Text>
        {b.shieldBusy ? <ActivityIndicator color={c.muted} /> : <SoftButton label="Turn on" icon="shield.lefthalf.filled" primary onPress={() => void b.setShield(true)} />}
        {b.error ? <Text style={[TYPE.footnote, { color: c.danger }]}>{b.error}</Text> : null}
      </Card>
    );
  }
  if (b.available && b.needsCompanies > 0) {
    const first = b.companies.find((co) => co.needs > 0);
    return (
      <Card index={1} style={styles.action}>
        <Text style={[TYPE.headline, { color: c.text }]}>{`${plural(b.needsCompanies, 'company is', 'companies are')} not blocked`}</Text>
        <Text style={[TYPE.body, { color: c.muted }]}>Open a company to block its domains. Blocking can break features that need them; you can undo it.</Text>
        {first ? <SoftButton label={`Start with ${first.company}`} primary onPress={() => openCompany(first.company)} /> : null}
      </Card>
    );
  }
  return (
    <Card index={1} style={styles.action}>
      <Text style={[TYPE.headline, { color: c.text }]}>Curious about one app?</Text>
      <Text style={[TYPE.body, { color: c.muted }]}>Start a check, use the app for a minute, then stop. You see the tracking companies looked up in that time.</Text>
      <SoftButton label="Check one app" icon="stopwatch" primary onPress={() => router.push('/app-check')} />
    </Card>
  );
}

const styles = StyleSheet.create({
  action: { gap: SPACE.m - 4, padding: SPACE.l },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
});
