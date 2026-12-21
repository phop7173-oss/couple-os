import { Link } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing } from "../src/constants/theme";
import { appRoutes } from "../src/navigation/routes";

/**
 * The unmatched-route destination. Any deep link or navigation to a path that
 * does not exist in Couple OS lands here with an honest explanation and a
 * safe way back home instead of a crash or a broken route.
 */
export default function NotFoundScreen(): React.JSX.Element {
  return (
    <View style={styles.screen}>
      <Text style={styles.eyebrow}>COUPLE OS</Text>
      <Text style={styles.title}>Route not found</Text>
      <Text style={styles.body}>This destination does not exist in Couple OS.</Text>
      <Link href={appRoutes.home} asChild>
        <Pressable style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}>
          <Text style={styles.buttonLabel}>Back to Home</Text>
        </Pressable>
      </Link>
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
    color: colors.text,
    fontSize: 20,
    fontWeight: "800",
  },
  body: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
  button: {
    marginTop: spacing.md,
    borderColor: colors.accent,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: spacing.xl,
  },
  buttonPressed: {
    backgroundColor: colors.surfaceSoft,
  },
  buttonLabel: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: "700",
  },
});