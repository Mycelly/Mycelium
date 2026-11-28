// TEMPORARY: preview of the Soft building blocks in light and dark. Reached from Settings in dev builds only.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { makeTheme, ThemeContext, useTheme } from '../theme';
import { Card } from '../ui/soft/Card';
import { DotMatrix } from '../ui/soft/DotMatrix';
import { HeroCard } from '../ui/soft/HeroCard';
import { IconButton, ListCard, ListRow, Pill, SectionHeader, StatTile } from '../ui/soft/parts';

// Fake numbers for the preview only.
const SERIES = [3, 5, 2, 8, 12, 9, 4, 2, 1, 1, 0, 2, 6, 14, 18, 11, 9, 13, 16, 10, 7, 12, 15, 9];

function Gallery({ name }: { name: string }) {
  const t = useTheme();
  const c = t.colors;
  const [rows, setRows] = useState(['Google', 'Meta', 'Branch']);
  const noop = () => {};
  return (
    <View style={[styles.gallery, { backgroundColor: c.bg }]}>
      <Text style={[styles.mode, { color: c.muted }]}>{`${name} · preview, fake numbers`}</Text>

      <HeroCard
        index={0}
        label="Tracker lookups today"
        value={128}
        caption="of 1,174 lookups went to tracking companies"
        series={SERIES}
        highlight={[23]}
        alert={[13, 14]}
        right={<Pill label="9 need blocking" tone="danger" />}
      />

      <View style={styles.tiles}>
        <StatTile index={1} value={6} label="companies" />
        <StatTile index={2} value={9} label="need blocking" tone="danger" />
        <StatTile index={3} value={2} label="blocked" tone="good" />
      </View>

      <View style={styles.pills}>
        <Pill label="Needs blocking" tone="danger" />
        <Pill label="Blocked" tone="good" />
        <Pill label="Analytics" tone="neutral" />
        <Pill label="Live" tone="accent" />
      </View>

      <View style={styles.icons}>
        <IconButton icon="gearshape" glyph="⚙" label="Settings" onPress={noop} />
        <IconButton icon="dot.radiowaves.left.and.right" glyph="≋" label="Live" onPress={noop} variant="dark" />
        <IconButton icon="hand.raised.fill" glyph="✋" label="Block" onPress={noop} variant="accent" />
        <IconButton icon="arrow.clockwise" glyph="↻" label="Refresh" onPress={noop} size={36} />
      </View>

      <SectionHeader
        title="Needs blocking"
        action={{ label: 'Shuffle', onPress: () => setRows((r) => (r.length === 3 ? [r[1], r[2]] : ['Google', 'Meta', 'Branch'])) }}
      />
      <ListCard index={4}>
        {rows.map((name) => (
          <ListRow
            key={name}
            title={name}
            subtitle="3 of 4 domains not blocked · Analytics"
            icon="exclamationmark.shield.fill"
            glyph="!"
            tone="danger"
            right={<Pill label="3" tone="danger" dot={false} />}
            chevron
            onPress={noop}
          />
        ))}
        <ListRow key="ok" title="Adjust" subtitle="All domains blocked" icon="checkmark.shield.fill" glyph="✓" tone="good" right={<Pill label="Blocked" tone="good" />} />
      </ListCard>

      <SectionHeader title="Texture" />
      <Card index={5} onPress={noop} accessibilityLabel="Pressable card">
        <View style={styles.texture}>
          <View style={styles.textureText}>
            <Text style={[styles.cardTitle, { color: c.text }]}>Nothing to show yet</Text>
            <Text style={[styles.cardBody, { color: c.muted }]}>Empty states use the dot matrix lightly. Press this card to see the press scale.</Text>
          </View>
          <DotMatrix cols={10} rows={8} dot={5} gap={5} />
        </View>
      </Card>
    </View>
  );
}

export default function SoftPreview() {
  const [run, setRun] = useState(0);
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic">
      <Pressable accessibilityRole="button" onPress={() => setRun((n) => n + 1)} style={styles.replay}>
        <Text style={styles.replayText}>Replay animations</Text>
      </Pressable>
      {([['Light', false], ['Dark', true]] as const).map(([name, dark]) => (
        <ThemeContext.Provider key={`${name}-${run}`} value={makeTheme('soft', dark)}>
          <Gallery name={name} />
        </ThemeContext.Provider>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  replay: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 18 },
  replayText: { color: '#5b5bd6', fontSize: 16, fontWeight: '600' },
  gallery: { padding: 16, paddingBottom: 40, gap: 12 },
  mode: { fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 8, marginLeft: 4 },
  tiles: { flexDirection: 'row', gap: 10 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  icons: { flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 4 },
  texture: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  textureText: { flex: 1 },
  cardTitle: { fontSize: 17, fontWeight: '600' },
  cardBody: { fontSize: 14, lineHeight: 19, marginTop: 4 },
});
