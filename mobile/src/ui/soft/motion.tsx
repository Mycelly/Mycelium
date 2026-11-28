// Quiet motion for Soft. Everything runs on the UI thread (shared values), and Reduce Motion turns it off.
import { useEffect } from 'react';
import { Pressable } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  LinearTransition,
  ReduceMotion,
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
