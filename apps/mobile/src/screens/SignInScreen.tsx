import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { authProvider, mobileAuthMode } from "../lib/config";
import { DEV_PARTNERS } from "../lib/devPartners";
import { useIdentity } from "../lib/identity";
import { colors, radius, spacing } from "../constants/theme";

export interface SignInScreenProps {
  message?: string;
}

/**
 * Sign-in entry (Milestone 1, Android-first).
 *
 * - provider mode: a managed provider is configured. The provider SDK
 *   adapter (Clerk-first) is integrated once Himura creates the provider
 *   account and keys; until then this screen says so honestly instead of
 *   faking a login.
 * - dev mode: explicit development identities, only when the build opted
 *   in with EXPO_PUBLIC_DEV_AUTH_ENABLED=true and no provider is set.
 * - unconfigured: explains what configuration is missing.
 */
export function SignInScreen(props: SignInScreenProps): React.JSX.Element {
  const { signIn, restoring } = useIdentity();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Text style={styles.eyebrow}>COUPLE OS</Text>
        <Text style={styles.title}>
          {mobileAuthMode === "dev" ? "Development sign-in" : "Sign in"}
        </Text>

        {restoring ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.body}>Restoring your session…</Text>
          </View>
        ) : mobileAuthMode === "provider" ? (
          <Text style={styles.body}>
            Sign-in is provided by {authProvider ?? "the managed auth provider"}. The provider
            integration is configured for this build; completing sign-in requires the provider
            account keys to be set up by the app owner. No account is created here and no
            credentials are collected by Couple OS itself.
          </Text>
        ) : mobileAuthMode === "dev" ? (
          <>
            <Text style={styles.body}>
              This development build has no provider login yet. Choose which partner you are
              testing as. Dev identities only work while the server runs with
              DEV_AUTH_ENABLED=true and no managed-auth provider configured.
            </Text>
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
          </>
        ) : (
          <Text style={styles.body}>
            Sign-in is not configured in this build. Set the managed-auth provider
            (EXPO_PUBLIC_AUTH_PROVIDER and EXPO_PUBLIC_AUTH_PUBLISHABLE_KEY), or enable the
            development identity explicitly for local testing.
          </Text>
        )}

        {props.message !== undefined && !restoring && (
          <View style={styles.messageCard}>
            <Text style={styles.messageText}>{props.message}</Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  center: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.lg },
  eyebrow: { color: colors.accent, fontSize: 12, letterSpacing: 1.5, fontWeight: "700" },
  title: { color: colors.text, fontSize: 24, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: 14, lineHeight: 21 },
  messageCard: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: spacing.md,
    marginTop: spacing.xs,
  },
  messageText: { color: colors.text, fontSize: 14, lineHeight: 20 },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "600",
    marginTop: spacing.md,
  },
  partners: { gap: spacing.sm },
  partnerButton: {
    borderColor: colors.accent,
    borderRadius: radius.sm,
    borderWidth: 1,
    backgroundColor: colors.surface,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    gap: 4,
  },
  partnerPressed: { backgroundColor: colors.border },
  partnerLabel: { color: colors.accent, fontSize: 16, fontWeight: "700" },
  partnerId: { color: colors.textMuted, fontSize: 13 },
});
