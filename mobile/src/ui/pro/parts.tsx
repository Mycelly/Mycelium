// Pro building blocks: dense stat grid, monospace domain row with long-press copy and an inline block control.
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../theme';
import { categoryColor, TYPE } from '../../theme/soft';
import { confirmBlock, useBlocking } from '../blocking';
import { isBlockedStatus, statusLabel, type TableRow } from '../model';
import { Card } from '../soft/Card';
import { copyText } from '../soft/kit';

export const hhmm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Grid of small numbers, 3 per row. */
export function StatGrid({ items }: { items: { label: string; value: string | number; tone?: 'danger' | 'good' }[] }) {
  const t = useTheme();
  const c = t.colors;
  return (
    <Card padded={false} style={styles.grid}>
      {items.map((it) => (
        <View key={it.label} style={[styles.cell, { borderColor: c.separator }]} accessible accessibilityLabel={`${it.label}: ${it.value}`}>
          <Text style={[styles.cellNum, { color: it.tone === 'danger' ? c.danger : it.tone === 'good' ? c.good : c.text, fontFamily: t.fonts.mono }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>
            {typeof it.value === 'number' ? it.value.toLocaleString() : it.value}
          </Text>
          <Text style={[TYPE.footnote, { color: c.muted }]} numberOfLines={1}>{it.label}</Text>
        </View>
      ))}
    </Card>
  );
}

/** One domain: hits, domain (mono), company, first-last seen, status, action. Long-press copies the domain. */
export function DomainLine({ r, onCopied, showCompany = true }: { r: TableRow; onCopied: (d: string) => void; showCompany?: boolean }) {
  const t = useTheme();
  const c = t.colors;
  const b = useBlocking();
  const st = statusLabel(r.status, b.available);
  const stColor = isBlockedStatus(r.status) ? c.good : r.status === 'needs' && b.available ? c.danger : c.muted;
  return (
    <Pressable
      onPress={showCompany && r.company ? () => router.push({ pathname: '/company/[name]', params: { name: r.company! } }) : undefined}
      onLongPress={() => void copyText(r.domain).then(() => onCopied(r.domain))}
      delayLongPress={350}
      accessibilityRole={showCompany && r.company ? 'button' : undefined}
      accessibilityLabel={`${r.domain}${r.company ? `, ${r.company}` : ''}, ${r.hits} lookups, first ${hhmm(r.firstSeen)}, last ${hhmm(r.lastSeen)}${st ? `, ${st}` : ''}`}
      accessibilityHint={showCompany && r.company ? 'Opens the company. Long-press to copy the domain' : 'Long-press to copy the domain'}
      style={({ pressed }) => [styles.line, { backgroundColor: pressed ? c.separator : 'transparent' }]}
    >
      <Text style={[styles.hits, { color: r.company ? c.text : c.muted, fontFamily: t.fonts.mono }]}>{r.hits}</Text>
      <View style={styles.main}>
        <Text style={[TYPE.mono, { color: r.company ? c.text : c.muted, fontFamily: t.fonts.mono, fontWeight: r.company ? '600' : '400' }]} numberOfLines={1} ellipsizeMode="middle">{r.domain}</Text>
        <View style={styles.meta}>
          {r.category ? <View style={[styles.dot, { backgroundColor: categoryColor(r.category, t.dark) }]} /> : null}
          <Text style={[styles.metaText, { color: c.muted, fontFamily: t.fonts.mono }]} numberOfLines={1}>
            {`${showCompany && r.company ? `${r.company} · ` : ''}${hhmm(r.firstSeen)}–${hhmm(r.lastSeen)}${st ? ' · ' : ''}`}
            <Text style={{ color: stColor }}>{st}</Text>
            {r.refused > 0 && isBlockedStatus(r.status) ? ` · ${r.refused} refused` : ''}
          </Text>
        </View>
      </View>
      <Action r={r} />
    </Pressable>
  );
}

/** Block (confirm) / Undo / Allow / Refuse again; nothing where blocking is not available. */
function Action({ r }: { r: TableRow }) {
  const t = useTheme();
  const c = t.colors;
  const b = useBlocking();
  if (r.status === 'pending') return <ActivityIndicator color={c.muted} accessibilityLabel={`Updating ${r.domain}`} />;
  if (!b.available) return null;
  const btn = (label: string, a11y: string, run: () => void, danger?: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} hitSlop={8} onPress={run} style={({ pressed }) => [styles.btn, { borderColor: danger ? c.danger : c.separator, opacity: pressed ? 0.6 : 1 }]}>
      <Text style={[styles.btnText, { color: danger ? c.danger : c.accent }]}>{label}</Text>
    </Pressable>
  );
  if (r.status === 'yours') return btn('Undo', `Undo block of ${r.blockedBy ?? r.domain}`, () => void b.undo(r.blockedBy ?? r.domain));
  if (r.status === 'shield') return btn('Allow', `Allow ${r.domain}`, () => void b.allow(r.domain));
  if (r.status === 'allowed') return btn('Undo', `Refuse ${r.allowedBy ?? r.domain} again`, () => void b.unallow(r.allowedBy ?? r.domain));
  if (r.status === 'needs') return btn('Block', `Block ${r.domain}`, () => confirmBlock(r.domain, r.company ?? r.domain, () => void b.block(r.domain)), true);
  return null;
}

export function Copied({ domain }: { domain: string | null }) {
  const t = useTheme();
  if (!domain) return null;
  return (
    <View style={[styles.toast, { backgroundColor: t.colors.text }]} accessibilityLiveRegion="polite" pointerEvents="none">
      <Text style={[TYPE.footnote, { color: t.colors.bg, fontFamily: t.fonts.mono }]} numberOfLines={1}>{`Copied ${domain}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', overflow: 'hidden' },
  cell: { width: '33.333%', paddingHorizontal: 12, paddingVertical: 10, borderRightWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
  cellNum: { fontSize: 20, lineHeight: 24, fontWeight: '600', fontVariant: ['tabular-nums'] },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 7, minHeight: 48 },
  hits: { width: 34, fontSize: 13, textAlign: 'right', fontVariant: ['tabular-nums'] },
  main: { flex: 1, minWidth: 0, gap: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 11, lineHeight: 14, flexShrink: 1 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  btn: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, minHeight: 30, justifyContent: 'center' },
  btnText: { fontSize: 13, fontWeight: '600' },
  toast: { position: 'absolute', alignSelf: 'center', bottom: 120, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, maxWidth: '90%' },
});

export const proStyles = StyleSheet.create({ sep: { height: StyleSheet.hairlineWidth, marginLeft: 56 } });
