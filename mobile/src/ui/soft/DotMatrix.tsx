import { StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme';

interface Props {
  cols?: number;
  rows?: number;
  dot?: number;
  gap?: number;
  color?: string;
  /** Where the halftone is densest. */
  from?: 'top-right' | 'bottom-left' | 'center';
}

const MAX_DOTS = 300;

/** Static halftone dot grid used as a subtle texture (empty states, onboarding, card corners). */
export function DotMatrix({ cols = 18, rows = 10, dot = 4, gap = 6, color, from = 'top-right' }: Props) {
  const t = useTheme();
  const fill = color ?? t.colors.text;
  const c = Math.max(1, Math.min(cols, Math.floor(MAX_DOTS / Math.max(1, rows))));
  const [ox, oy] = from === 'top-right' ? [c - 1, 0] : from === 'bottom-left' ? [0, rows - 1] : [(c - 1) / 2, (rows - 1) / 2];
  const far = Math.hypot(Math.max(ox, c - 1 - ox), Math.max(oy, rows - 1 - oy)) || 1;

  return (
    <View style={styles.grid} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      {Array.from({ length: rows }, (_, y) => (
        <View key={y} style={[styles.row, { gap, marginTop: y ? gap : 0 }]}>
          {Array.from({ length: c }, (_, x) => {
            const k = 1 - Math.hypot(x - ox, y - oy) / far; // 1 near the origin, 0 far away
            const size = dot * (0.35 + 0.65 * k);
            return (
              <View key={x} style={[styles.cell, { width: dot, height: dot }]}>
                <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: fill, opacity: 0.06 + 0.22 * k }} />
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row' },
  cell: { alignItems: 'center', justifyContent: 'center' },
});
