export type AuthGateDecision = "content" | "gate";

/**
 * Resolves the auth-aware navigation boundary for a signed-in state.
 *
 * This is intentionally a pure function so the boundary decision is testable
 * without rendering: the component only switches on it and never invents an
 * identity.
 */
export function resolveAuthGate(signedIn: boolean): AuthGateDecision {
  return signedIn ? "content" : "gate";
}