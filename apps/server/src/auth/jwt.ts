import {
  createLocalJWKSet,
  createRemoteJWKSet,
  jwtVerify,
  type JWK,
  type LocalJWKSet,
  type RemoteJWKSet,
} from "jose";
import type { AuthenticatedUser, TokenVerifier } from "./types";

/**
 * Verifies JWTs signed by a managed-auth provider against its JSON Web Key
 * Set. This is the standard mechanism used by every major managed provider
 * (Clerk, Supabase Auth, Auth0, Firebase, Cognito): the provider publishes
 * its public keys at a JWKS endpoint, and the server verifies the signature,
 * issuer, and audience of presented bearer tokens.
 *
 * Verification is strict and fails closed: any signature, expiry, issuer,
 * or audience mismatch resolves to `null` — never a fabricated user.
 */
export interface JwtVerifierOptions {
  /** Provider name stamped on the authenticated user (e.g. "supabase"). */
  provider?: string;
  /**
   * Expected `role` claim when the provider sends one. Supabase access
   * tokens for signed-in users carry `role: "authenticated"`; the public
   * anon key and the service-role key carry other roles and must never
   * authenticate as a user.
   */
  expectedRole?: string;
}

export class JwtTokenVerifier implements TokenVerifier {
  constructor(
    private readonly jwks: RemoteJWKSet | LocalJWKSet,
    private readonly issuer?: string,
    private readonly audience?: string,
    private readonly authorizedParty?: string,
    private readonly options: JwtVerifierOptions = {},
  ) {}

  async verify(token: string): Promise<AuthenticatedUser | null> {
    try {
      const { payload } = await jwtVerify(token, this.jwks, {
        issuer: this.issuer,
        audience: this.audience,
      });
      const id = typeof payload.sub === "string" && payload.sub !== "" ? payload.sub : null;
      if (id === null) {
        return null;
      }
      // Clerk-style authorized-party check: enforced when the token carries
      // `azp` and one is configured (native tokens may omit it).
      const azp = (payload as Record<string, unknown>).azp;
      if (
        this.authorizedParty !== undefined &&
        typeof azp === "string" &&
        azp !== this.authorizedParty
      ) {
        return null;
      }
      const claims = payload as Record<string, unknown>;
      if (this.options.expectedRole !== undefined && claims.role !== this.options.expectedRole) {
        return null;
      }
      // Display name: top-level `name`, else Supabase `user_metadata`.
      const metadata =
        typeof claims.user_metadata === "object" && claims.user_metadata !== null
          ? (claims.user_metadata as Record<string, unknown>)
          : {};
      const name = [claims.name, metadata.name, metadata.full_name].find(
        (value): value is string => typeof value === "string" && value !== "",
      );
      return {
        id,
        ...(this.options.provider !== undefined ? { provider: this.options.provider } : {}),
        ...(name !== undefined ? { displayName: name } : {}),
      };
    } catch {
      return null;
    }
  }
}

/** Verifier backed by a remote provider JWKS endpoint. */
export function createRemoteTokenVerifier(
  jwksUrl: string,
  issuer: string | null,
  audience: string | null,
  authorizedParty: string | null = null,
  options: JwtVerifierOptions = {},
): TokenVerifier {
  const jwks = createRemoteJWKSet(new URL(jwksUrl));
  return new JwtTokenVerifier(
    jwks,
    issuer ?? undefined,
    audience ?? undefined,
    authorizedParty ?? undefined,
    options,
  );
}

/** Verifier backed by a local key set (used by tests and tooling). */
export function createLocalTokenVerifier(
  keys: JWK[],
  issuer: string | null,
  audience: string | null,
  authorizedParty: string | null = null,
  options: JwtVerifierOptions = {},
): TokenVerifier {
  const jwks = createLocalJWKSet({ keys });
  return new JwtTokenVerifier(
    jwks,
    issuer ?? undefined,
    audience ?? undefined,
    authorizedParty ?? undefined,
    options,
  );
}