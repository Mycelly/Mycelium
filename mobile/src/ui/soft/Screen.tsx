import { createContext, type ReactElement, type ReactNode, useContext } from 'react';
import { type RefreshControlProps, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../theme';

/** Height of the floating tab bar (without the home-indicator inset). */
export const TAB_BAR_HEIGHT = 64;

/** Gap between the floating tab bar and the bottom edge / home indicator. */
export const tabBarBottom = (safeBottom: number) => Math.max(safeBottom, 8);

/**
 * Space a tab screen leaves at the bottom so the floating tab bar never covers content: bar + its gap + 32 pt.
 * Set by the tabs layout from the real safe area, because the tab navigator gives its screens a bottom inset of 0.
 */
export const TabBarSpaceContext = createContext(TAB_BAR_HEIGHT + 34 + 32);
export const useTabBarSpace = () => useContext(TabBarSpaceContext);

interface Props {
  title: string;
  /** One line under the title (e.g. device + status). */
  subtitle?: ReactNode;
  children: ReactNode;
  refreshControl?: ReactElement<RefreshControlProps>;
  /** Tab screens leave room for the tab bar; pushed screens (company detail) do not. */
  tab?: boolean;
}

/** Soft tab screen: title at the top safe area (no empty gap), 16 pt sides, room for the tab bar. */
export function SoftScreen({ title, subtitle, children, refreshControl, tab = true }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = useTabBarSpace();
  return (
    <ScrollView
      style={{ backgroundColor: t.colors.bg }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: tab ? bottom : 48 }]}
      refreshControl={refreshControl}
      contentInsetAdjustmentBehavior="never"
    >
      <Text style={[styles.title, { color: t.colors.text }]} accessibilityRole="header" maxFontSizeMultiplier={1.4}>{title}</Text>
      {subtitle ? <View style={styles.subtitle}>{subtitle}</View> : null}
      {children}
    </ScrollView>
  );
}

/** Content for a pushed screen with a native header (company detail): same margins, no own title. */
export function SoftPushedScreen({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <ScrollView style={{ backgroundColor: t.colors.bg }} contentContainerStyle={[styles.content, styles.pushed]} contentInsetAdjustmentBehavior="automatic">
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 16 },
  pushed: { paddingTop: 8, paddingBottom: 48 },
  title: { fontSize: 34, fontWeight: '700', letterSpacing: -0.6, marginTop: 8 },
  subtitle: { marginTop: -8 },
});
