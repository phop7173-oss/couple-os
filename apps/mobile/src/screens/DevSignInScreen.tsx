import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DEV_PARTNERS } from "../lib/devPartners";
import { useIdentity } from "../lib/identity";
import { colors, radius, spacing } from "../constants/theme";

export interface DevSignInScreenProps {
  /** Honest explanation of the protected area behind this sign-in. */
  message?: string;
}

/**
 * The development sign-in screen for the Couple OS development harness.
 *
 * It offers exactly the two seeded development identities (Partner A and
 * Partner B) and records the chosen identity with the existing
 * IdentityProvider — it never fabricates authentication. Real authorization
 * always remains enforced by the backend; a production app will replace this
 * screen with the managed-auth provider sign-in instead.
 */
export function DevSignInScreen(props: DevSignInScreenProps): React.JSX.Element {
  const { signIn } = useIdentity();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Text style={styles.eyebrow}>COUPLE OS</Text>
        <Text style={styles.title}>Development sign-in</Text>
        <Text style={styles.body}>
          This development build has no login yet. Choose which partner you are testing as.
          Dev identities only work while the server runs with DEV_AUTH_ENABLED=true and no
          managed-auth provider configured.
        </Text>

        {props.message !== undefined && (
          <View style={styles.messageCard}>
            <Text style={styles.messageText}>{props.message}</Text>
          </View>
        )}

        <Text style={styles.sectionLabel}>CHOOSE A DEVELOPMENT IDENTITY</Text>
        <View style={styles.partners}>
          {DEV_PARTNERS.map((partner) => (
            <Pressable
              key={partner.role}
              id={`dev-sign-in-${partner.role}`}
              style={({ pressed }) => [styles.partnerButton, pressed && styles.partnerPressed]}
              onPress={() => signIn(partner.userId)}
            >
              <Text style={styles.partnerLabel}>{partner.label}</Text>
              <Text style={styles.partnerId}>{partner.userId}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  eyebrow: {
    color: colors.accent,
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "700",
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "800",
  },
  body: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 21,
  },
  messageCard: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: spacing.md,
    marginTop: spacing.xs,
  },
  messageText: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "600",
    marginTop: spacing.md,
  },
  partners: {
    gap: spacing.sm,
  },
  partnerButton: {
    borderColor: colors.accent,
    borderRadius: radius.sm,
    borderWidth: 1,
    backgroundColor: colors.surface,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    gap: 4,
  },
  partnerPressed: {
    backgroundColor: colors.border,
  },
  partnerLabel: {
    color: colors.accent,
    fontSize: 16,
    fontWeight: "700",
  },
  partnerId: {
    color: colors.textMuted,
    fontSize: 13,
  },
});
