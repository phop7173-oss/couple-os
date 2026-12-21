import { createElement } from "react";

/**
 * Node-safe stand-in for `@expo/vector-icons`, used ONLY by the Vitest
 * suite through a resolver alias in `vitest.probe.config.ts` (same
 * pattern as the react-native stub). The real package ships ESM that
 * the node test runner cannot resolve; tests only need to know which
 * icon rendered. The Metro app bundle never sees this file.
 */

function makeIconSet(): (props: { name: string }) => React.JSX.Element {
  function Icon(props: { name: string }): React.JSX.Element {
    return createElement("div", { "data-testid": `icon-${props.name}` });
  }
  return Icon;
}

export const Ionicons = makeIconSet();
export const MaterialIcons = makeIconSet();
export const FontAwesome = makeIconSet();
export const Feather = makeIconSet();
export const AntDesign = makeIconSet();
