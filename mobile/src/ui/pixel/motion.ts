// One looping clock for the whole Pixel scene, on the UI thread. Reduce Motion (or leaving the screen) stops it.
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { type SharedValue, useFrameCallback, useReducedMotion, useSharedValue } from 'react-native-reanimated';

/** 48 s: a whole number of every cycle below (bob 1.6 s, orbit 2.4 s, frames 0.5 s / 0.67 s), so the loop is seamless. */
export const LOOP_MS = 48_000;
/** The clock moves in 12 fps steps: pixel-art pacing, and sprites only update 12 times a second. */
const STEP_MS = 250 / 3;

export function usePixelClock(): { clock: SharedValue<number>; still: boolean } {
  const still = useReducedMotion();
  const clock = useSharedValue(0);
  const frames = useFrameCallback((f) => {
    const t = Math.floor((f.timeSinceFirstFrame % LOOP_MS) / STEP_MS) * STEP_MS;
    if (t !== clock.get()) clock.set(t);
  }, false);
  useFocusEffect(
    useCallback(() => {
      frames.setActive(!still);
      if (still) clock.set(0);
      return () => frames.setActive(false);
    }, [frames, clock, still]),
  );
  return { clock, still };
}

/** Sprite frame at time t (ms). */
export function frameAt(t: number, fps: number, frames: number, phase: number): number {
  'worklet';
  return Math.floor(t / (1000 / fps) + phase * 7) % frames;
}

/** Whole art pixels only, so motion stays crisp and steps like pixel art. */
export function wave(t: number, periodMs: number, phase: number, amp: number): number {
  'worklet';
  return Math.round(Math.sin(2 * Math.PI * (t / periodMs + phase)) * amp);
}
export function wave2(t: number, periodMs: number, phase: number, amp: number): number {
  'worklet';
  return Math.round(Math.cos(2 * Math.PI * (t / periodMs + phase)) * amp);
}
