import { useScrollToTop } from 'expo-router';
import { createContext, type ComponentRef, type ReactElement, type ReactNode, useContext, useRef } from 'react';
import { type FlatList, type ListRenderItem, type RefreshControlProps, type ScrollView, StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, Extrapolation } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../theme';
import { softTokens } from '../../theme/soft';
import { Text } from '../../theme/Text';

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

/** Ref for a tab screen's scroller: tapping the active tab scrolls it back to the top. */
export function useTabScrollRef<T extends typeof ScrollView | typeof FlatList>() {
  const ref = useRef<ComponentRef<T>>(null);
  useScrollToTop(ref as unknown as Parameters<typeof useScrollToTop>[0]);
  return ref;
}

/** Height of the solid bar under the status bar. */
const BAR = 44;
/** Scroll distance over which the large title hands over to the small one. */
const COLLAPSE = 36;

interface Props {
  title: string;
  /** Small status on the title row (DeviceLine: dot + device). */
  subtitle?: ReactNode;
  children: ReactNode;
  refreshControl?: ReactElement<RefreshControlProps>;
  /** Tab screens leave room for the tab bar; pushed screens (company detail) do not. */
  tab?: boolean;
}

/** Solid bar under the status bar (content never scrolls under it): small title fades in as the large one scrolls away. */
function useHeader(title: string, subtitle?: ReactNode) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => { y.set(e.contentOffset.y); });
  const small = useAnimatedStyle(() => ({ opacity: interpolate(y.get(), [COLLAPSE * 0.5, COLLAPSE], [0, 1], Extrapolation.CLAMP) }));
  const line = useAnimatedStyle(() => ({ opacity: interpolate(y.get(), [0, COLLAPSE], [0, 1], Extrapolation.CLAMP) }));
  const big = useAnimatedStyle(() => ({ opacity: interpolate(y.get(), [0, COLLAPSE * 0.8], [1, 0], Extrapolation.CLAMP) }));
  const bar = (
    <View style={[styles.bar, { height: insets.top + BAR, paddingTop: insets.top, backgroundColor: t.colors.bg }]} pointerEvents="box-none">
      <Animated.View style={[styles.barInner, small]} pointerEvents="box-none">
        <Text style={[styles.smallTitle, { color: t.colors.text }]} numberOfLines={1} accessibilityElementsHidden importantForAccessibility="no">{title}</Text>
        {subtitle ? <View style={styles.barRight}>{subtitle}</View> : null}
      </Animated.View>
      <Animated.View style={[styles.hairline, { backgroundColor: t.colors.separator }, line]} />
    </View>
  );
  const head = (
    <Animated.View style={[styles.titleRow, big]}>
      <Text style={[styles.title, { color: t.colors.text }]} accessibilityRole="header" maxFontSizeMultiplier={1.4} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{title}</Text>
      {subtitle ? <View style={styles.titleRight}>{subtitle}</View> : null}
    </Animated.View>
  );
  return { bar, head, onScroll, top: 4 };
}

/** Soft tab screen: solid compact header, 16 pt sides, room for the tab bar. */
export function SoftScreen({ title, subtitle, children, refreshControl, tab = true }: Props) {
  const t = useTheme();
  const k = softTokens(t);
  const bottom = useTabBarSpace();
  const h = useHeader(title, subtitle);
  const ref = useTabScrollRef<typeof ScrollView>();
  return (
    <View style={[styles.flex, { backgroundColor: t.colors.bg }]}>
      {h.bar}
      <Animated.ScrollView
        ref={ref}
        style={styles.flex}
        contentContainerStyle={[styles.content, { gap: k.gap, paddingTop: h.top, paddingBottom: tab ? bottom : 48 }]}
        refreshControl={refreshControl}
        onScroll={h.onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
      >
        {h.head}
        {children}
      </Animated.ScrollView>
    </View>
  );
}

interface ListProps<T> {
  title: string;
  subtitle?: ReactNode;
  /** Controls above the rows (search, filters). */
  header?: ReactNode;
  data: T[];
  renderItem: ListRenderItem<T>;
  keyExtractor: (item: T) => string;
  empty?: ReactNode;
  footer?: ReactNode;
  refreshControl?: ReactElement<RefreshControlProps>;
}

/** Tab screen for long lists (Pro): virtualised rows, same header, margins and tab bar room as SoftScreen. */
export function SoftListScreen<T>({ title, subtitle, header, data, renderItem, keyExtractor, empty, footer, refreshControl }: ListProps<T>) {
  const t = useTheme();
  const k = softTokens(t);
  const bottom = useTabBarSpace();
  const h = useHeader(title, subtitle);
  const ref = useTabScrollRef<typeof FlatList>();
  return (
    <View style={[styles.flex, { backgroundColor: t.colors.bg }]}>
      {h.bar}
      <Animated.FlatList
        ref={ref as never}
        style={styles.flex}
        contentContainerStyle={{ paddingTop: h.top, paddingBottom: bottom, paddingHorizontal: 16 }}
        data={data}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={refreshControl}
        onScroll={h.onScroll}
        scrollEventThrottle={16}
        initialNumToRender={20}
        windowSize={9}
        ListHeaderComponent={
          <View style={[styles.listHead, { gap: k.gap - 4 }]}>
            {h.head}
            {header}
          </View>
        }
        ListEmptyComponent={empty ? <>{empty}</> : undefined}
        ListFooterComponent={footer ? <View style={styles.listFoot}>{footer}</View> : undefined}
      />
    </View>
  );
}

/** Content for a pushed screen with a native header (company detail): same margins, no own title. */
export function SoftPushedScreen({ children }: { children: ReactNode }) {
  const t = useTheme();
  const k = softTokens(t);
  return (
    <Animated.ScrollView style={{ backgroundColor: t.colors.bg }} contentContainerStyle={[styles.content, styles.pushed, { gap: k.gap }]} contentInsetAdjustmentBehavior="automatic">
      {children}
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 16 },
  pushed: { paddingTop: 8, paddingBottom: 48 },
  bar: { zIndex: 1 },
  barInner: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  barRight: { position: 'absolute', right: 16, maxWidth: '24%' },
  smallTitle: { fontSize: 17, fontWeight: '600', maxWidth: '50%' },
  hairline: { height: StyleSheet.hairlineWidth },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 36 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.4, flexShrink: 1 },
  titleRight: { flexShrink: 0, maxWidth: '42%' },
  listHead: { marginBottom: 12 },
  listFoot: { gap: 12, marginTop: 16 },
});
