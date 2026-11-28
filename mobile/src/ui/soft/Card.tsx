import type { ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { useTheme } from '../../theme';
import { softTokens } from '../../theme/soft';
import { AnimatedPressable, enter, usePressScale } from './motion';

interface Props {
  children: ReactNode;
  /** Position in the screen's entrance stagger. Omit for no entrance animation. */
  index?: number;
  onPress?: () => void;
  accessibilityLabel?: string;
  padded?: boolean;
  /** Hero card background (white in light mode, dark in dark mode). */
  hero?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Large rounded card with a very soft shadow (light) or hairline border (dark). */
export function Card({ children, index, onPress, accessibilityLabel, padded = true, hero, style }: Props) {
  const t = useTheme();
  const k = softTokens(t.dark);
  const press = usePressScale();
  const look: StyleProp<ViewStyle> = [
    { backgroundColor: hero ? k.heroCard.bg : t.colors.surface, borderRadius: k.radius.card, borderCurve: 'continuous', padding: padded ? 16 : 0 },
    k.shadow,
    k.border && !hero ? { borderWidth: StyleSheet.hairlineWidth, borderColor: k.border } : null,
    style,
  ];
  const entering = index === undefined ? undefined : enter(index);

  if (!onPress) {
    return (
      <Animated.View entering={entering} style={look} accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel}>
        {children}
      </Animated.View>
    );
  }
  return (
    <Animated.View entering={entering}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        style={[look, press.style]}
      >
        {children}
      </AnimatedPressable>
    </Animated.View>
  );
}
