import { createElement, type ReactNode } from "react";

/**
 * Node-safe stand-in for `react-native-safe-area-context`, used ONLY by the
 * Vitest suite through a resolver alias in `vitest.probe.config.ts`. The real
 * package re-exports Flow react-native sources that a node test runner cannot
 * parse. The Metro app bundle never sees this file.
 */

export interface SafeAreaViewProps {
  children?: ReactNode;
}

export function SafeAreaView(props: SafeAreaViewProps): React.JSX.Element {
  return createElement("div", props);
}
