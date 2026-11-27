import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../theme';

export function SectionHeader({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[styles.sh, { color: t.colors.muted }]}>{children.toUpperCase()}</Text>;
}

export function Group({ children }: { children: ReactNode }) {
  const t = useTheme();
  const items = Children.toArray(children);
  return (
    <View style={[styles.group, { backgroundColor: t.colors.surface, borderRadius: t.radius }]}>
      {items.map((child, i) => (
        <View key={i}>
          {i > 0 && <View style={[styles.sep, { backgroundColor: t.colors.separator }]} />}
          {child}
        </View>
      ))}
    </View>
  );
}

interface RowProps {
  title: string;
  subtitle?: string;
  value?: string;
  left?: ReactNode;
  right?: ReactNode;
  mono?: boolean;
  onPress?: () => void;
  chevron?: boolean;
}

export function Row({ title, subtitle, value, left, right, mono, onPress, chevron }: RowProps) {
  const t = useTheme();
  const body = (
    <View style={styles.row}>
      {left}
      <View style={styles.text}>
        <Text
          numberOfLines={1}
          style={[mono ? { fontFamily: t.fonts.mono, fontSize: 14 } : styles.title, { color: t.colors.text }]}
        >
          {title}
        </Text>
        {subtitle ? <Text style={[styles.sub, { color: t.colors.muted }]}>{subtitle}</Text> : null}
      </View>
      {value ? <Text style={[styles.value, { color: t.colors.muted }]}>{value}</Text> : null}
      {right}
      {chevron ? <Text style={[styles.chev, { color: t.colors.faint }]}>›</Text> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ backgroundColor: pressed ? t.colors.separator : 'transparent' })}>
      {body}
    </Pressable>
  );
}

export function Note({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[styles.note, { color: t.colors.muted }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  sh: { fontSize: 13, marginLeft: 14, marginBottom: 6, letterSpacing: 0.2 },
  group: { overflow: 'hidden', marginBottom: 22 },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 14 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 11, minHeight: 44 },
  text: { flex: 1, minWidth: 0 },
  title: { fontSize: 16 },
  sub: { fontSize: 13, marginTop: 1 },
  value: { fontSize: 16, marginLeft: 8 },
  chev: { fontSize: 22, marginLeft: 8, marginTop: -2 },
  note: { fontSize: 13, lineHeight: 18, paddingHorizontal: 14, marginTop: -12, marginBottom: 22 },
});
