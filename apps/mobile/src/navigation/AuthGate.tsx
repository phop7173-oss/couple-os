import type { ReactNode } from "react";
import { useIdentity } from "../lib/identity";
import { DevSignInScreen } from "../screens/DevSignInScreen";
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
 * otherwise the gate renders the development sign-in screen instead of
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

  return <DevSignInScreen message={props.message} />;
}
