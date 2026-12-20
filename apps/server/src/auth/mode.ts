import type { AuthConfig } from "../config";

/**
 * The active authentication mode:
 *
 * - `token`  — a managed provider is configured (`AUTH_JWKS_URL`); bearer
 *   JWTs are verified against its JWKS. The development identity header is
 *   never honored in this mode.
 * - `dev`    — no managed provider and `DEV_AUTH_ENABLED=true`; the
 *   development-only identity header is honored. Loudly logged as unsafe
 *   outside local development.
 * - `closed` — no usable authentication; every protected route rejects with
 *   401. This is the honest fail-closed default.
 */
export type AuthMode = "token" | "dev" | "closed";

export function resolveAuthMode(config: AuthConfig): AuthMode {
  if (config.jwksUrl !== null) {
    return "token";
  }
  if (
    config.provider === null &&
    config.devAuthEnabled &&
    config.environment !== "production"
  ) {
    return "dev";
  }
  return "closed";
}