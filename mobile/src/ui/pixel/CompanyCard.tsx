import { router } from 'expo-router';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { BLOCK_NOTE, useBlocking } from '../blocking';
import { categoryBlurb, categoryLabel, timeAgo } from '../data';
import { confirmBlock } from '../native/NeedsBlocking';
import { hash } from './scene';
import { Sprite } from './Sprite';
import type { SpriteName } from './atlas';

export const PIX = { bg: '#2a1e2e', panel: '#3b2a3f', ink: '#fff7e6', muted: '#c9b8a6', red: '#e8455a', green: '#7fd04a', line: '#d9b98a' };

interface Props { company: string | null; category?: string; inLive: boolean; font?: string; onClose: () => void }

/** Pixel company card: needs-blocking info from the shared hook, Block (with confirm) and Undo per domain. */
export function CompanyCard({ company, category, inLive, font, onClose }: Props) {
  const b = useBlocking();
  const reduce = useReducedMotion();
  const domains = company ? b.forCompany(company) : [];
  const needs = domains.filter((d) => d.status === 'needs').length;
  const f = (size: number, color: string = PIX.ink) => ({ fontFamily: font, fontSize: size, lineHeight: size + 6, color });

  let status: string;
  if (!inLive || domains.length === 0) status = 'Seen only in the App Privacy Report, not in live monitoring, so there is nothing to block here.';
  else if (!b.available) status = b.reason;
  else if (needs > 0) status = `${needs} of ${domains.length} tracker ${domains.length === 1 ? 'domain' : 'domains'} not blocked.`;
  else status = 'All its tracker domains are blocked.';

  return (
    <Modal visible={company !== null} transparent animationType={reduce ? 'none' : 'fade'} onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button">
        <Pressable style={styles.panel} onPress={() => {}} accessible={false}>
          {company ? (
            <ScrollView contentContainerStyle={styles.content}>
              <View style={styles.head}>
                <View style={styles.portrait} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <View style={{ width: 18, height: 16 }}>
                    <Sprite name={`snoop_${(hash(company) % 3) + 1}` as SpriteName} x={0} y={0} anchored={false} />
                  </View>
                </View>
                <View style={styles.headText}>
                  <Text style={f(20)} accessibilityRole="header">{company}</Text>
                  {category ? <Text style={f(13, PIX.muted)}>{categoryLabel(category)}</Text> : null}
                </View>
              </View>
              {category ? <Text style={f(14, PIX.muted)}>{categoryBlurb(category)}</Text> : null}
              <Text style={f(14, b.available && needs > 0 ? PIX.red : PIX.ink)}>{status}</Text>

              {inLive && domains.length > 0 ? (
                <View style={styles.list}>
                  {domains.map((d) => (
                    <View key={d.domain} style={styles.row}>
                      <View style={styles.rowText} accessible accessibilityLabel={`${d.domain}, ${d.hits} lookups, ${timeAgo(d.lastSeen)}`}>
                        <Text style={f(13)} numberOfLines={1}>{d.domain}</Text>
                        <Text style={f(11, PIX.muted)}>{`${d.hits} ${d.hits === 1 ? 'lookup' : 'lookups'} · ${timeAgo(d.lastSeen)}`}</Text>
                      </View>
                      {d.status === 'pending' ? <ActivityIndicator color={PIX.muted} accessibilityLabel={`Updating ${d.domain}`} /> : null}
                      {d.status === 'blocked' ? <Text style={f(12, PIX.green)}>Blocked by DNS</Text> : null}
                      {d.status === 'yours' ? (
                        <PixButton font={font} label="Undo" a11y={`Undo block of ${d.domain}`} onPress={() => void b.undo(d.domain)} />
                      ) : null}
                      {d.status === 'needs' && b.available ? (
                        <PixButton font={font} label="Block" a11y={`Block ${d.domain}`} danger onPress={() => confirmBlock(d.domain, company, () => void b.block(d.domain))} />
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}
              {b.error ? <Text style={f(12, PIX.red)}>{b.error}</Text> : null}
              {domains.some((d) => d.status === 'yours') ? <Text style={f(12, PIX.muted)}>{BLOCK_NOTE}</Text> : null}

              <View style={styles.buttons}>
                {inLive ? (
                  <PixButton font={font} label="Details" a11y={`Open ${company} details`} onPress={() => { onClose(); router.push({ pathname: '/company/[name]', params: { name: company } }); }} />
                ) : null}
                <PixButton font={font} label="Close" a11y="Close" onPress={onClose} />
              </View>
            </ScrollView>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function PixButton({ label, a11y, onPress, danger, font }: { label: string; a11y: string; onPress: () => void; danger?: boolean; font?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.btn, { backgroundColor: danger ? PIX.red : PIX.panel, transform: [{ translateY: pressed ? 2 : 0 }] }]}
    >
      <Text style={{ fontFamily: font, fontSize: 14, color: PIX.ink }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(20,12,22,0.6)', justifyContent: 'center', padding: 16 },
  panel: { maxHeight: '80%', backgroundColor: PIX.bg, borderWidth: 3, borderColor: PIX.line, borderRadius: 0 },
  content: { padding: 16, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  portrait: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: PIX.panel, borderWidth: 2, borderColor: PIX.line },
  headText: { flex: 1 },
  list: { borderTopWidth: 2, borderColor: PIX.panel },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: 2, borderColor: PIX.panel, minHeight: 48 },
  rowText: { flex: 1, minWidth: 0 },
  buttons: { flexDirection: 'row', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' },
  btn: { minHeight: 44, minWidth: 64, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: PIX.line },
});
