// Quiet motion for Soft. Everything runs on the UI thread (shared values), and Reduce Motion turns it off.
import { useEffect } from 'react';
import { Pressable, type StyleProp, TextInput, type TextInputProps, type TextStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  LinearTransition,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

export const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const EASE = Easing.out(Easing.cubic);
const SPRING = { damping: 22, stiffness: 320, mass: 0.6 };

/** Staggered card entrance: item i starts 60 ms after item i-1 (capped). Skipped with Reduce Motion. */
export const enter = (i = 0) =>
  FadeInDown.duration(380).delay(Math.min(i, 8) * 60).easing(EASE).reduceMotion(ReduceMotion.System);

/** Smooth position changes when list rows are added or removed. */
export const listLayout = LinearTransition.duration(260).easing(EASE).reduceMotion(ReduceMotion.System);

/** Press scale for cards and buttons. With Reduce Motion the scale stays at 1. */
export function usePressScale(to = 0.97) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return {
    style,
    onPressIn: () => scale.set(withSpring(reduce ? 1 : to, SPRING)),
    onPressOut: () => scale.set(withSpring(1, SPRING)),
  };
}

/** 0 -> 1 once on mount (e.g. chart growth). Instant with Reduce Motion. */
export function useGrow(duration = 700) {
  const reduce = useReducedMotion();
  const p = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    p.set(reduce ? 1 : withTiming(1, { duration, easing: EASE }));
  }, [p, reduce, duration]);
  return p;
}

const AnimatedInput = Animated.createAnimatedComponent(TextInput);

/** Number that counts up to `value` on the UI thread (no setState per frame). */
export function CountUp({ value, style, suffix = '' }: { value: number; style?: StyleProp<TextStyle>; suffix?: string }) {
  const reduce = useReducedMotion();
  const n = useSharedValue(reduce ? value : 0);
  useEffect(() => {
    n.set(reduce ? value : withTiming(value, { duration: 900, easing: EASE }));
  }, [n, value, reduce]);
  const animatedProps = useAnimatedProps(() => ({ text: `${Math.round(n.get())}${suffix}` }) as unknown as TextInputProps);
  return (
    <AnimatedInput
      editable={false}
      pointerEvents="none"
      underlineColorAndroid="transparent"
      defaultValue={`${reduce ? value : 0}${suffix}`}
      animatedProps={animatedProps}
      accessibilityLabel={`${value}${suffix}`}
      maxFontSizeMultiplier={1.3}
      style={[{ padding: 0, margin: 0, fontVariant: ['tabular-nums'] }, style]}
    />
  );
}
