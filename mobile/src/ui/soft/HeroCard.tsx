import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../theme/Text';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useTheme } from '../../theme';
import { softTokens, TYPE } from '../../theme/soft';
import { CountUp } from './kit';
import { Card } from './Card';
import { useGrow } from './motion';
import { HourChart } from '../HourChart';
import type { HourSlot } from '../model';

interface Props {
  label: string;
  value: number;
  suffix?: string;
  caption?: string;
  /** e.g. lookups per hour, oldest first. One thin line per value. No chart when empty or all zero. */
  series?: number[];
  /** Tracker lookups per clock hour: shown as the shared panel chart instead of `series`. */
  slots?: HourSlot[];
  hideOther?: boolean;
  /** Indexes drawn in the accent colour (e.g. the current hour). */
  highlight?: number[];
  /** Indexes drawn in red (e.g. hours with trackers that need blocking). */
  alert?: number[];
  right?: ReactNode;
  /** Simple view: the number at hero size. */
  big?: boolean;
  /** Small line under the chart (e.g. time range). */
  footer?: string;
  index?: number;
  onPress?: () => void;
}

const CHART_H = 64;

/** One hero card per screen (white in light mode, dark in dark mode): key number, caption and a thin bar chart. */
export function HeroCard({ label, value, suffix, caption, series = [], slots, hideOther, highlight = [], alert = [], right, big, footer, index, onPress }: Props) {
  const t = useTheme();
  const k = softTokens(t);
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
      <CountUp value={value} suffix={suffix} style={[big ? styles.big : styles.value, { color: k.heroCard.text }]} />
      {caption ? <Text style={[styles.caption, { color: k.heroCard.muted }]}>{caption}</Text> : null}

      {slots ? <View style={styles.panel}><HourChart slots={slots} height={72} hideOther={hideOther} /></View> : hasChart ? <Animated.View style={[styles.chart, { transformOrigin: 'bottom' }, chartStyle]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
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
      {footer ? <Text style={[styles.footer, { color: k.heroCard.muted }]}>{footer}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { padding: 24 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 24 },
  label: { fontSize: 13, fontWeight: '500' },
  value: { fontSize: 48, fontWeight: '700', letterSpacing: -1.5, marginTop: 8 },
  caption: { fontSize: 17, lineHeight: 22 },
  big: { ...TYPE.hero, marginTop: 4 },
  footer: { fontSize: 13, lineHeight: 18, marginTop: 8 },
  chart: { height: CHART_H, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 24 },
  line: { width: 3, borderRadius: 1.5 },
  panel: { marginTop: 20 },
});
