import { Pressable, StyleSheet, Text, View } from "react-native";
import { navigationErrorCopy, type ErrorCopy } from "./navigationState";
import { colors, radius, spacing } from "../constants/theme";

export interface RouteErrorScreenProps {
  error: Error;
  onRetry: () => void | Promise<void>;
}

export type { ErrorCopy };

/**
 * Safe, visible error state for navigation failures (unmatched routes, route
 * load errors, render crashes). Errors are handled visibly instead of leaving
 * the user on a broken screen.
 */
export function RouteErrorScreen(props: RouteErrorScreenProps): React.JSX.Element {
  const copy = navigationErrorCopy(props.error, "Unknown navigation error.");

  return (
    <View style={styles.screen}>
      <Text style={styles.eyebrow}>COUPLE OS</Text>
      <Text style={[styles.title, { color: colors.danger }]}>{copy.title}</Text>
      <Text style={styles.body}>{copy.body}</Text>
      <Text style={styles.detail}>{copy.detail}</Text>
      <Pressable
        onPress={() => void props.onRetry()}
        style={({ pressed }) => [styles.retry, pressed && styles.retryPressed]}
      >
        <Text style={styles.retryLabel}>{copy.retryLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.background,
  },
  eyebrow: {
    color: colors.accent,
    fontSize: 13,
    letterSpacing: 3,
    fontWeight: "700",
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
  },
  body: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
  detail: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
  retry: {
    marginTop: spacing.md,
    borderColor: colors.accent,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: spacing.xl,
  },
  retryPressed: {
    backgroundColor: colors.surfaceSoft,
  },
  retryLabel: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: "700",
  },
});
