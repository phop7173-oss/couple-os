import type { AuthConfig } from "../config";
import { createRemoteTokenVerifier } from "./jwt";
import type { TokenVerifier } from "./types";

export { resolveAuthMode, type AuthMode } from "./mode";
export {
  createLocalTokenVerifier,
  createRemoteTokenVerifier,
  JwtTokenVerifier,
} from "./jwt";
export type { AuthenticatedUser, TokenVerifier } from "./types";

/**
 * Builds the active token verifier from configuration. Returns `null` when
 * no managed provider is configured (dev or closed modes), in which case
 * bearer tokens are never verified.
 */
export function createAuthVerifier(auth: AuthConfig): TokenVerifier | null {
  if (auth.jwksUrl === null) {
    return null;
  }
  return createRemoteTokenVerifier(auth.jwksUrl, auth.issuer, auth.audience, auth.authorizedParty, {
    ...(auth.provider !== null ? { provider: auth.provider } : {}),
    // Supabase user access tokens carry role=authenticated; anon and
    // service-role keys must never authenticate as a user.
    ...(auth.provider === "supabase" ? { expectedRole: "authenticated" } : {}),
  });
}