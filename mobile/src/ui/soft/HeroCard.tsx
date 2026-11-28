import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useTheme } from '../../theme';
import { softTokens } from '../../theme/soft';
import { Card } from './Card';
import { useGrow } from './motion';

interface Props {
  label: string;
  value: number;
  suffix?: string;
  caption?: string;
  /** e.g. lookups per hour, oldest first. One thin line per value. No chart when empty or all zero. */
  series?: number[];
  /** Indexes drawn in the accent colour (e.g. the current hour). */
  highlight?: number[];
  /** Indexes drawn in red (e.g. hours with trackers that need blocking). */
  alert?: number[];
  right?: ReactNode;
  index?: number;
  onPress?: () => void;
}

const CHART_H = 64;

/** One hero card per screen (white in light mode, dark in dark mode): key number, caption and a thin bar chart. */
export function HeroCard({ label, value, suffix, caption, series = [], highlight = [], alert = [], right, index, onPress }: Props) {
  const t = useTheme();
  const k = softTokens(t.dark);
  const grow = useGrow();
  const chartStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: grow.get() }] }));
  const max = Math.max(1, ...series);
  const hasChart = series.some((v) => v > 0);

  return (
    <Card hero index={index} onPress={onPress} style={styles.hero} accessibilityLabel={`${label}: ${value.toLocaleString()}${suffix ?? ''}${caption ? `, ${caption}` : ''}`}>
      <View style={styles.top}>
        <Text style={[styles.label, { color: k.heroCard.muted }]}>{label}</Text>
        {right}
      </View>
      <Text style={[styles.value, { color: k.heroCard.text }]} maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit>
        {`${value.toLocaleString()}${suffix ?? ''}`}
      </Text>
      {caption ? <Text style={[styles.caption, { color: k.heroCard.muted }]}>{caption}</Text> : null}

      {hasChart ? <Animated.View style={[styles.chart, { transformOrigin: 'bottom' }, chartStyle]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {series.map((v, i) => (
          <View
            key={i}
            style={[
              styles.line,
              {
                height: Math.max(3, (v / max) * CHART_H),
                backgroundColor: alert.includes(i) ? t.colors.danger : highlight.includes(i) ? k.heroCard.barHi : k.heroCard.bar,
              },
            ]}
          />
        ))}
      </Animated.View> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { padding: 24 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 24 },
  label: { fontSize: 13, fontWeight: '500' },
  value: { fontSize: 48, fontWeight: '700', letterSpacing: -1.5, marginTop: 8 },
  caption: { fontSize: 17, lineHeight: 22 },
  chart: { height: CHART_H, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 24 },
  line: { width: 3, borderRadius: 1.5 },
});
