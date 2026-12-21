import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { SupabaseClient } from "@supabase/supabase-js";
import { authProvider, mobileAuthMode, supabaseConfigured } from "../lib/config";
import { DEV_PARTNERS } from "../lib/devPartners";
import { useIdentity } from "../lib/identity";
import { getSupabaseClient, signInWithEmail, signUpWithEmail } from "../lib/supabase";
import { colors, radius, spacing } from "../constants/theme";
import { CoupleMascot } from "../components/CoupleMascot";
import { FadeInView } from "../components/motion";

export interface SignInScreenProps {
  message?: string;
  /** Injectable Supabase client for tests; defaults to the shared client. */
  supabaseClient?: Pick<SupabaseClient, "auth"> | null;
}

/**
 * Sign-in entry (Android-first).
 *
 * - Supabase mode: email/password sign-in and sign-up against Supabase
 *   Auth (chosen 2026-12-20). Errors are shown honestly; when email
 *   confirmation is enabled, sign-up says to check the inbox instead of
 *   pretending the user is signed in.
 * - dev mode: explicit development identities, only when the build opted
 *   in with EXPO_PUBLIC_DEV_AUTH_ENABLED=true and no provider is set.
 * - unconfigured: explains what configuration is missing. No fake login.
 */
export function SignInScreen(props: SignInScreenProps): React.JSX.Element {
  const { signIn, signInWithSession, restoring } = useIdentity();
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const supabase =
    props.supabaseClient !== undefined ? props.supabaseClient : getSupabaseClient();
  const showSupabaseForm = supabaseConfigured && supabase !== null;

  async function submit(): Promise<void> {
    if (supabase === null || busy) {
      return;
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail.includes("@") || trimmedEmail.length < 3) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result =
        mode === "sign-in"
          ? await signInWithEmail(supabase, trimmedEmail, password)
          : await signUpWithEmail(supabase, trimmedEmail, password);
      if (result.error !== null) {
        setError(result.error);
      } else if (result.session !== null) {
        // Identity also updates via onAuthStateChange; applying directly
        // makes the transition immediate.
        signInWithSession(result.session);
      } else if (result.confirmationRequired) {
        setNotice(
          "Account created. Check your email to confirm your address, then sign in.",
        );
        setMode("sign-in");
      }
    } catch {
      setError("Could not reach the sign-in service. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <FadeInView>
          <CoupleMascot mood="happy" size={170} />
        </FadeInView>
        <Text style={styles.eyebrow}>COUPLE OS</Text>
        <Text style={styles.title}>
          {mobileAuthMode === "dev"
            ? "Development sign-in"
            : mode === "sign-up" && showSupabaseForm
              ? "Create your account"
              : "Sign in"}
        </Text>

        {restoring ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.body}>Restoring your session…</Text>
          </View>
        ) : showSupabaseForm ? (
          <>
            <Text style={styles.body}>
              {mode === "sign-in"
                ? "Sign in with the email and password for your Couple OS account."
                : "Create your account with an email and password. Your partner creates their own account, then you pair with an invite code."}
            </Text>
            <TextInput
              id="auth-email"
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              editable={!busy}
            />
            <TextInput
              id="auth-password"
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textContentType={mode === "sign-up" ? "newPassword" : "password"}
              editable={!busy}
              onSubmitEditing={() => void submit()}
            />
            {error !== null && <Text style={styles.errorText}>{error}</Text>}
            {notice !== null && <Text style={styles.noticeText}>{notice}</Text>}
            <Pressable
              id="auth-submit"
              style={({ pressed }) => [
                styles.primaryButton,
                (pressed || busy) && styles.primaryPressed,
              ]}
              onPress={() => void submit()}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color={colors.background} />
              ) : (
                <Text style={styles.primaryLabel}>
                  {mode === "sign-in" ? "Sign in" : "Create account"}
                </Text>
              )}
            </Pressable>
            <Pressable
              id="auth-toggle-mode"
              onPress={() => {
                setMode(mode === "sign-in" ? "sign-up" : "sign-in");
                setError(null);
                setNotice(null);
              }}
              disabled={busy}
            >
              <Text style={styles.toggleLabel}>
                {mode === "sign-in"
                  ? "New to Couple OS? Create an account"
                  : "Already have an account? Sign in"}
              </Text>
            </Pressable>
          </>
        ) : mobileAuthMode === "provider" ? (
          <Text style={styles.body}>
            Sign-in is provided by {authProvider ?? "the managed auth provider"}, but this
            build is missing its public configuration. Set EXPO_PUBLIC_SUPABASE_URL and
            EXPO_PUBLIC_SUPABASE_ANON_KEY (see docs/SUPABASE-SETUP.md) and rebuild. No
            account is created here and no credentials are collected until then.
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
            Sign-in is not configured in this build. Set EXPO_PUBLIC_SUPABASE_URL and
            EXPO_PUBLIC_SUPABASE_ANON_KEY (see docs/SUPABASE-SETUP.md), or enable the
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
  input: {
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 16,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  errorText: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  noticeText: { color: colors.success, fontSize: 14, lineHeight: 20 },
  primaryButton: {
    borderRadius: radius.sm,
    backgroundColor: colors.accent,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    marginTop: spacing.xs,
  },
  primaryPressed: { opacity: 0.7 },
  primaryLabel: { color: colors.background, fontSize: 16, fontWeight: "700" },
  toggleLabel: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
    paddingVertical: spacing.sm,
  },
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
