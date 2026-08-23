import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useIdentity } from "../lib/identity";
import { resolveAuthGate, type AuthGateDecision } from "./authGate";
import { colors, radius, spacing } from "../constants/theme";

export interface AuthGateProps {
  /** Honest explanation of why this area is protected. */
  message?: string;
  children: ReactNode;
}

export type { AuthGateDecision };

/**
 * The authentication-aware navigation boundary for protected Couple OS areas.
 *
 * When the user holds a signed-in identity the protected content is shown;
 * otherwise the gate renders an honest "sign-in required" state instead of
 * granting access. The boundary reflects the development identity harness and
 * never fabricates authentication: real authorization always remains enforced
 * by the backend.
 */
export function AuthGate(props: AuthGateProps): React.JSX.Element {
  const { userId } = useIdentity();
  const decision = resolveAuthGate(userId !== null);

  if (decision === "content") {
    return <>{props.children}</>;
  }

  return (
    <View style={styles.gate}>
      <Text style={styles.eyebrow}>COUPLE OS</Text>
      <Text style={styles.title}>Sign-in required</Text>
      <Text style={styles.body}>
        {props.message ??
          "This area is part of your private shared space and requires a signed-in identity. In this development build, sign in by opening Movie Date and entering your user ID."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gate: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: spacing.lg,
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
    fontSize: 18,
    fontWeight: "700",
  },
  body: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 21,
  },
});
