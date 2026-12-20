import { createElement, type ReactNode } from "react";

/**
 * Node-safe stand-in for the `react-native` entry module, used ONLY by the
 * Vitest suite through a resolver alias in `vitest.probe.config.ts`. The real
 * react-native package ships Flow sources that a node test runner cannot
 * parse, and these unit tests exercise component logic and props — not native
 * styling or layout.
 *
 * Every passthrough renders its props onto a plain host element so tests can
 * query by `id` and invoke handlers such as `onPress` exactly as written
 * against the real components. The Metro app bundle never sees this file.
 */

export type RNStyle = Record<string, unknown>;

export interface HostProps {
  children?: ReactNode;
  style?: RNStyle | RNStyle[] | ((state: { pressed?: boolean; focused?: boolean }) => RNStyle | RNStyle[]);
}

function makeHost(type: string): (props: HostProps) => React.JSX.Element {
  function Host(props: HostProps): React.JSX.Element {
    return createElement(type, props);
  }
  Host.displayName = type;
  return Host;
}

export const View = makeHost("div");
export const Text = makeHost("span");
export const Pressable = makeHost("div");
export const ScrollView = makeHost("div");
export const KeyboardAvoidingView = makeHost("div");
export const TextInput = makeHost("input");
export const ActivityIndicator = (): null => null;

export const StyleSheet = {
  create<T extends Record<string, RNStyle>>(styles: T): T {
    return styles;
  },
  flatten(style: RNStyle | RNStyle[] | undefined): RNStyle {
    if (style === undefined) {
      return {};
    }
    return (Array.isArray(style) ? style : [style]).reduce<RNStyle>(
      (merged, entry) => ({ ...merged, ...entry }),
      {},
    );
  },
};

export const AppState = {
  currentState: "active",
  addEventListener: (_type: string, _listener: (state: string) => void) => ({
    remove: () => undefined,
  }),
};

export const Platform = {
  OS: "web",
  Version: 0,
  select<T>(specifics: { default?: T; native?: T; web?: T; android?: T; ios?: T }): T | undefined {
    return specifics.web ?? specifics.default;
  },
};
