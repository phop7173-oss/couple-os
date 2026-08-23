import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { routeLabel } from "./navigationState";
import { colors, spacing } from "../constants/theme";

export interface RouteLoadingScreenProps {
  /**
   * The route that is currently loading (Expo Router's `contextKey`, e.g.
   * `"./cinema.tsx"`). When absent a generic label is used.
   */
  route?: string;
}

/**
 * Honest loading state shown while a navigation destination is being
 * prepared. It never fabricates content: it only reports that the area is
 * loading.
 */
export function RouteLoadingScreen(props: RouteLoadingScreenProps): React.JSX.Element {
  return (
    <View style={styles.screen}>
      <ActivityIndicator color={colors.accent} size="large" />
      <Text style={styles.title}>Loading…</Text>
      <Text style={styles.body}>Preparing {routeLabel(props.route)}.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.background,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  body: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
  },
});
