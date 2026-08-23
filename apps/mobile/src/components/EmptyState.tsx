import { StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing } from "../constants/theme";

export interface EmptyStateProps {
  title: string;
  body: string;
  /** Short badge that makes the state honest, e.g. "COMING SOON". */
  badge?: string;
}

/**
 * Deliberate empty/setup state for Couple OS areas that are not implemented
 * yet. It never fabricates data: it only explains what is missing and that it
 * will arrive in a future update.
 */
export function EmptyState(props: EmptyStateProps): React.JSX.Element {
  return (
    <View style={styles.card}>
      {props.badge !== undefined && (
        <View style={styles.badge}>
          <Text style={styles.badgeLabel}>{props.badge}</Text>
        </View>
      )}
      <Text style={styles.title}>{props.title}</Text>
      <Text style={styles.body}>{props.body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  badge: {
    alignSelf: "flex-start",
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  badgeLabel: {
    color: colors.accent,
    fontSize: 11,
    letterSpacing: 1.5,
    fontWeight: "700",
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
  },
});