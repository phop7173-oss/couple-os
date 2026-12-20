import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { idSchema } from "@couple-os/shared";
import type { AuthConfig } from "../config";
import { resolveAuthMode } from "../auth/mode";
import type { AuthenticatedUser, TokenVerifier } from "../auth/types";

export type { AuthenticatedUser } from "../auth/types";

declare module "fastify" {
  interface FastifyRequest {
    user?: AuthenticatedUser;
  }
}

export interface AuthSeamOptions {
  auth: AuthConfig;
  /**
   * Active token verifier when a managed provider is configured. `null` in
   * dev or closed modes, where bearer tokens are never verified.
   */
  verifier: TokenVerifier | null;
}

/**
 * Development-only identity header. Only honored when dev auth is explicitly
 * enabled (`DEV_AUTH_ENABLED=true`) AND no managed-auth provider is
 * configured. It is NOT authentication and grants no security: it exists so
 * the readiness flow can be exercised end-to-end on two devices before the
 * managed-auth provider is wired.
 */
export const DEV_USER_HEADER = "x-couple-os-dev-user";

const BEARER_PREFIX = "Bearer ";

/**
 * Establishes authenticated user identity in Fastify from managed
 * authentication.
 *
 * Modes (see `resolveAuthMode`):
 *
 * - `token` — the `Authorization: Bearer <JWT>` header is verified against
 *   the configured provider JWKS (issuer + audience enforced). `request.user`
 *   is populated from the verified `sub` claim. The development header is
 *   ignored entirely in this mode.
 * - `dev`   — `request.user` is resolved from the development-only header.
 *   Only reachable via the explicit `DEV_AUTH_ENABLED=true` opt-in with no
 *   provider configured. A loud warning is logged.
 * - `closed`— no identity is ever resolved; protected routes reject with 401.
 *
 * Protected routes call `requireUser` to enforce authentication; membership
 * and couple authorization build on `request.user` without further rewrites.
 */
export function registerAuthSeam(app: FastifyInstance, options: AuthSeamOptions): void {
  const mode = resolveAuthMode(options.auth);

  if (mode === "token") {
    if (options.verifier === null) {
      throw new Error("AUTH_JWKS_URL is set but no token verifier was provided");
    }
    const verifier = options.verifier;
    app.log.info(
      `Managed-auth verification enabled via ${options.auth.jwksUrl}. ` +
        "Bearer tokens are verified against the provider JWKS; the development identity header is ignored.",
    );
    app.addHook("onRequest", async (request) => {
      request.user = await resolveBearerUser(request.headers.authorization, verifier);
    });
    return;
  }

  if (mode === "dev") {
    app.log.warn(
      "Dev auth is ENABLED. `request.user` is resolved from the development-only " +
        `'${DEV_USER_HEADER}' header. Never enable this outside local development.`,
    );
    app.addHook("onRequest", async (request) => {
      const raw = request.headers[DEV_USER_HEADER];
      if (typeof raw !== "string" || raw === "") {
        return;
      }
      const parsed = idSchema.safeParse(raw);
      if (parsed.success) {
        request.user = { id: parsed.data, provider: "dev" };
      }
    });
    return;
  }

  app.log.warn(
    "No managed-auth provider is configured and dev auth is disabled. " +
      "Protected routes reject all requests with 401 until AUTH_JWKS_URL (or DEV_AUTH_ENABLED) is configured.",
  );
}

async function resolveBearerUser(
  authorization: string | undefined,
  verifier: TokenVerifier,
): Promise<AuthenticatedUser | undefined> {
  if (authorization === undefined) {
    return undefined;
  }
  if (!authorization.startsWith(BEARER_PREFIX)) {
    return undefined;
  }
  const token = authorization.slice(BEARER_PREFIX.length).trim();
  if (token === "") {
    return undefined;
  }
  return (await verifier.verify(token)) ?? undefined;
}

/**
 * Returns the authenticated user or sends a 401 and returns null.
 * Auth-gated routes must call this first and bail when it returns null.
 */
export function requireUser(
  request: FastifyRequest,
  reply: FastifyReply,
): AuthenticatedUser | null {
  if (request.user === undefined) {
    void reply.status(401).send({
      error: { code: "UNAUTHORIZED", message: "Authentication required" },
    });
    return null;
  }
  return request.user;
}

/**
 * Extracts and validates a `:id` route param against {@link idSchema},
 * returning a 400 and null when the value is malformed. Guards against
 * arbitrary/oversized ids reaching the store (queries are parameterized, so
 * this is a robustness/form guard, not an injection guard). Returns the id on
 * success.
 */
export function requireIdParam(request: FastifyRequest, reply: FastifyReply): string | null {
  const { id } = request.params as { id: string };
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) {
    void reply.status(400).send({
      error: { code: "INVALID_ID", message: "The requested id is malformed" },
    });
    return null;
  }
  return parsed.data;
}