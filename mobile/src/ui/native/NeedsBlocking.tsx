import { router } from 'expo-router';
import { ActionSheetIOS, ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../theme';
import { type BlockDomain, type DomainStatus } from '../blockingView';
import { useBlocking } from '../blocking';
import { timeAgo } from '../data';
import { Group, Note, Row, SectionHeader } from './list';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function CountBadge({ n }: { n: number }) {
  const t = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: t.colors.danger }]} accessibilityLabel={`${n} not blocked`}>
      <Text style={styles.badgeText}>{n}</Text>
    </View>
  );
}

function StatusPill({ status }: { status: Exclude<DomainStatus, 'pending'> }) {
  const t = useTheme();
  const c = t.colors;
  const look = {
    needs: { label: 'Not blocked', fg: c.danger },
    blocked: { label: 'Blocked by DNS', fg: c.muted },
    yours: { label: 'Blocked', fg: c.good },
  }[status];
  return (
    <View style={[styles.pill, { backgroundColor: c.track }]}>
      <Text style={[styles.pillText, { color: look.fg }]}>{look.label}</Text>
    </View>
  );
}

/** Overview: count, red badge, top companies. */
export function NeedsBlockingSection() {
  const b = useBlocking();
  const top = b.companies.filter((co) => co.needs > 0).slice(0, 3);
  const open = (name: string) => router.push({ pathname: '/company/[name]', params: { name } });

  const rows = b.needsDomains === 0
    ? [<Row key="ok" title="Nothing needs blocking" subtitle="Every tracker domain seen is blocked" right={<StatusPill status="yours" />} />]
    : [
        <Row
          key="sum"
          title={`${plural(b.needsDomains, 'tracker domain', 'tracker domains')} not blocked`}
          subtitle={`From ${plural(b.needsCompanies, 'company', 'companies')}`}
          right={<CountBadge n={b.needsDomains} />}
        />,
        ...top.map((co) => (
          <Row
            key={co.company}
            title={co.company}
            subtitle={`${co.needs} of ${plural(co.domains, 'domain', 'domains')} not blocked`}
            right={<CountBadge n={co.needs} />}
            chevron
            onPress={() => open(co.company)}
          />
        )),
      ];

  return (
    <>
      <SectionHeader>Needs blocking</SectionHeader>
      <Group>{rows}</Group>
      <Note>{b.available ? 'Open a company to block its domains.' : b.reason}</Note>
    </>
  );
}

export function confirmBlock(domain: string, company: string, onConfirm: () => void) {
  const title = `Block ${domain}?`;
  const message = `This may break apps from ${company} that need this domain. You can undo it here.`;
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { title, message, options: ['Block', 'Cancel'], destructiveButtonIndex: 0, cancelButtonIndex: 1 },
      (i) => { if (i === 0) onConfirm(); },
    );
  } else {
    Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: 'Block', style: 'destructive', onPress: onConfirm }]);
  }
}

function Action({ label, color, onPress }: { label: string; color: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={({ pressed }) => [styles.action, { opacity: pressed ? 0.5 : 1 }]}>
      <Text style={[styles.actionText, { color }]}>{label}</Text>
    </Pressable>
  );
}

function DomainControl({ d }: { d: BlockDomain }) {
  const t = useTheme();
  const b = useBlocking();
  if (d.status === 'pending') return <ActivityIndicator style={styles.action} color={t.colors.muted} />;
  if (d.status === 'blocked') return <StatusPill status="blocked" />;
  if (d.status === 'yours') {
    return (
      <View style={styles.controls}>
        <StatusPill status="yours" />
        <Action label="Undo" color={t.colors.accent} onPress={() => void b.undo(d.domain)} />
      </View>
    );
  }
  if (!b.available) return null; // blocking UI stays hidden until capture can block
  const onBlock = b.available
    ? () => confirmBlock(d.domain, d.company, () => void b.block(d.domain))
    : () => Alert.alert('Blocking is not available yet', b.reason);
  return (
    <View style={styles.controls}>
      <StatusPill status="needs" />
      <Action label="Block" color={b.available ? t.colors.accent : t.colors.faint} onPress={onBlock} />
    </View>
  );
}

/** Company detail: per-domain status with Block / Undo. */
export function CompanyDomains({ company }: { company: string }) {
  const t = useTheme();
  const b = useBlocking();
  const domains = b.forCompany(company);
  const needs = domains.filter((d) => d.status === 'needs').length;
  return (
    <>
      <SectionHeader>{needs > 0 && b.available ? `Domains · ${needs} not blocked` : 'Domains'}</SectionHeader>
      <Group>
        {domains.map((d) => (
          <Row
            key={d.domain}
            title={d.domain}
            mono
            subtitle={`${plural(d.hits, 'lookup', 'lookups')} · ${timeAgo(d.lastSeen)}`}
            right={<DomainControl d={d} />}
          />
        ))}
      </Group>
      {b.error ? <Text style={[styles.error, { color: t.colors.danger }]}>{b.error}</Text> : null}
    </>
  );
}

const styles = StyleSheet.create({
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  badgeText: { color: '#ffffff', fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  pill: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 8 },
  pillText: { fontSize: 12, fontWeight: '500' },
  controls: { flexDirection: 'row', alignItems: 'center' },
  action: { marginLeft: 10, paddingVertical: 4 },
  actionText: { fontSize: 15, fontWeight: '600' },
  error: { fontSize: 13, lineHeight: 18, paddingHorizontal: 14, marginTop: -12, marginBottom: 22 },
});
