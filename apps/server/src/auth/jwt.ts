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
export class JwtTokenVerifier implements TokenVerifier {
  constructor(
    private readonly jwks: RemoteJWKSet | LocalJWKSet,
    private readonly issuer?: string,
    private readonly audience?: string,
    private readonly authorizedParty?: string,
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
      const name = (payload as Record<string, unknown>).name;
      return {
        id,
        ...(typeof name === "string" && name !== "" ? { displayName: name } : {}),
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
): TokenVerifier {
  const jwks = createRemoteJWKSet(new URL(jwksUrl));
  return new JwtTokenVerifier(
    jwks,
    issuer ?? undefined,
    audience ?? undefined,
    authorizedParty ?? undefined,
  );
}

/** Verifier backed by a local key set (used by tests and tooling). */
export function createLocalTokenVerifier(
  keys: JWK[],
  issuer: string | null,
  audience: string | null,
  authorizedParty: string | null = null,
): TokenVerifier {
  const jwks = createLocalJWKSet({ keys });
  return new JwtTokenVerifier(
    jwks,
    issuer ?? undefined,
    audience ?? undefined,
    authorizedParty ?? undefined,
  );
}