// One short line about who receives the lookups, with an (i) that opens the full text in a sheet.
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { type CaptureSource, captureNotice, HOTSPOT_NOTICE } from '../../capture';
import { useTheme } from '../../theme';
import { softTokens, SPACE, TYPE } from '../../theme/soft';
import { Text } from '../../theme/Text';

/** The one line kept on screen. */
export function shortNotice(src: CaptureSource | null): string {
  if (src === 'mycelium') return "Lookups go to our server on Cloudflare and are deleted after 24 h. Hotspot devices can appear here. DNS can't say which app.";
  if (src === 'nextdns') return "NextDNS receives your lookups. DNS can't say which app.";
  if (src === 'demo') return 'Demo data, made up. Nothing leaves this phone unless you use the Jetson brain.';
  return 'Nothing is sent until you start monitoring.';
}

function fullText(src: CaptureSource | null): string[] {
  if (src === 'mycelium') return [captureNotice('mycelium'), HOTSPOT_NOTICE, 'DNS only shows which domain was looked up and when. It never says which app made the lookup, and it cannot see what was sent.'];
  if (src === 'nextdns') return [captureNotice('nextdns'), 'DNS only shows which domain was looked up and when. It never says which app made the lookup, and it cannot see what was sent.'];
  if (src === 'demo') return [captureNotice('demo'), 'Every number in demo mode is made up for the example and labelled as demo. Demo data never blocks anything.'];
  return ['Monitoring sends your domain lookups to the Mycelium server (on Cloudflare) or to NextDNS. Nothing is sent until you start monitoring. Setup shows the full details before you install the profile.'];
}

/** Explanations that used to sit on the screens. */
const HOW_TO_READ = [
  'Charts show tracker lookups per hour for the last 24 hours: red got through, grey was refused. Tap a bar for that hour. Lookups that are not trackers are counted once, as "Other lookups".',
  'Tap a domain for its company. In Pro, long-press a domain to copy it.',
];

export function InfoNote({ src }: { src: CaptureSource | null }) {
  const t = useTheme();
  const c = t.colors;
  const k = softTokens(t);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${shortNotice(src)} More about privacy`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.line, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Text style={[TYPE.footnote, styles.text, { color: c.muted }]}>{shortNotice(src)}</Text>
        <SymbolView name="info.circle" size={17} tintColor={c.accent} fallback={<Text style={{ color: c.accent }}>ⓘ</Text>} />
      </Pressable>
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <View style={[styles.sheet, { backgroundColor: c.bg }]}>
          <View style={styles.sheetHead}>
            <Text style={[TYPE.headline, { color: c.text }]} accessibilityRole="header">Who sees your lookups</Text>
            <Pressable accessibilityRole="button" onPress={() => setOpen(false)} hitSlop={10}>
              <Text style={[TYPE.headline, { color: c.accent }]}>Done</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ gap: SPACE.m, paddingBottom: SPACE.xl }}>
            {[...fullText(src), ...HOW_TO_READ].map((p, i) => (
              <View key={i} style={[styles.para, { backgroundColor: c.surface, borderRadius: k.radius.card, padding: k.pad }]}>
                <Text style={[TYPE.body, { color: c.text }]}>{p}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.s, paddingVertical: 4 },
  text: { flex: 1 },
  sheet: { flex: 1, paddingHorizontal: SPACE.m, paddingTop: SPACE.m },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginBottom: SPACE.s },
  para: {},
});
