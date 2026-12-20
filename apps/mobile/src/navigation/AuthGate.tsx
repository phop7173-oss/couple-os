import type { ReactNode } from "react";
import { useIdentity } from "../lib/identity";
import { SignInScreen } from "../screens/SignInScreen";
import { resolveAuthGate, type AuthGateDecision } from "./authGate";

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
 * otherwise the gate renders the sign-in screen (provider, dev, or
 * unconfigured mode) instead of granting access. Real authorization always
 * remains enforced by the backend.
 */
export function AuthGate(props: AuthGateProps): React.JSX.Element {
  const { userId } = useIdentity();
  const decision = resolveAuthGate(userId !== null);

  if (decision === "content") {
    return <>{props.children}</>;
  }

  return <SignInScreen message={props.message} />;
}
