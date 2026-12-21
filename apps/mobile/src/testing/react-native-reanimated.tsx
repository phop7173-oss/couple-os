import { createElement, type ReactNode } from "react";

/**
 * Node-safe stand-in for `react-native-reanimated`, used ONLY by the
 * Vitest suite through a resolver alias in `vitest.probe.config.ts`
 * (same pattern as the react-native stub). Animation values resolve
 * immediately to their targets so component logic and rendering can be
 * tested; the Metro app bundle never sees this file.
 */

interface HostProps {
  children?: ReactNode;
  style?: unknown;
  [key: string]: unknown;
}

function makeHost(type: string): (props: HostProps) => React.JSX.Element {
  function Host(props: HostProps): React.JSX.Element {
    return createElement(type, props);
  }
  Host.displayName = type;
  return Host;
}

const Animated = {
  View: makeHost("div"),
  Text: makeHost("span"),
  ScrollView: makeHost("div"),
  createAnimatedComponent: <T,>(component: T): T => component,
};

export default Animated;

export function useSharedValue<T>(initial: T): { value: T } {
  return { value: initial };
}

export function useAnimatedStyle<T>(factory: () => T): T {
  return factory();
}

export function useDerivedValue<T>(factory: () => T): { value: T } {
  return { value: factory() };
}

export function useReducedMotion(): boolean {
  return false;
}

export function withTiming<T>(toValue: T): T {
  return toValue;
}

export function withSpring<T>(toValue: T): T {
  return toValue;
}

export function withDelay<T>(_delay: number, animation: T): T {
  return animation;
}

export function withRepeat<T>(animation: T): T {
  return animation;
}

export function withSequence<T>(...animations: T[]): T {
  return animations[animations.length - 1] as T;
}

export const Easing = {
  inOut: <T,>(fn: T): T => fn,
  sin: (value: number): number => value,
  linear: (value: number): number => value,
};
