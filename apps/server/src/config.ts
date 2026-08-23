export interface AuthConfig {
  /**
   * Human-selected managed-auth provider name (e.g. "clerk", "supabase").
   * Informational: the actual verification is driven by `jwksUrl`.
   * Setting a provider name also disables the development identity seam.
   */
  provider: string | null;
  /**
   * OIDC JWKS endpoint of the managed provider. When set, bearer JWTs are
   * verified against it and the development identity header is never
   * honored. All major managed providers (Clerk, Supabase Auth, Auth0,
   * Firebase, Cognito) publish a standard JWKS endpoint.
   */
  jwksUrl: string | null;
  /** Expected `iss` claim of tokens issued by the provider. */
  issuer: string | null;
  /** Expected `aud` claim of tokens issued by the provider. */
  audience: string | null;
  /**
   * Explicit opt-in for the development-only identity header. Never enable
   * outside local development. It is ignored whenever a managed-auth
   * provider (jwksUrl or provider name) is configured.
   */
  devAuthEnabled: boolean;
}

export interface ServerConfig {
  host: string;
  port: number;
  logLevel: "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";
  corsOrigin: string[];
  databaseUrl: string | undefined;
  auth: AuthConfig;
}

function parsePort(raw: string | undefined): number {
  const port = Number(raw ?? "8080");
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    return 8080;
  }
  return port;
}

function parseLogLevel(raw: string | undefined): ServerConfig["logLevel"] {
  const level = raw ?? "info";
  const allowed = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;
  return allowed.includes(level as (typeof allowed)[number]) ? (level as (typeof allowed)[number]) : "info";
}

function parseCorsOrigin(raw: string | undefined): string[] {
  if (raw === undefined || raw.trim() === "") {
    return [];
  }
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin !== "");
}

function parseStringOrNull(raw: string | undefined): string | null {
  if (raw === undefined || raw.trim() === "") {
    return null;
  }
  return raw.trim();
}

function parseBoolean(raw: string | undefined): boolean {
  return raw === "true" || raw === "1";
}

/**
 * Loads and validates server configuration from environment variables.
 * All values have safe defaults so the server starts without any `.env`.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  return {
    host: env.HOST ?? "0.0.0.0",
    port: parsePort(env.PORT),
    logLevel: parseLogLevel(env.LOG_LEVEL),
    corsOrigin: parseCorsOrigin(env.CORS_ORIGIN),
    databaseUrl: env.DATABASE_URL === "" ? undefined : env.DATABASE_URL,
    auth: {
      provider: parseStringOrNull(env.AUTH_PROVIDER),
      jwksUrl: parseStringOrNull(env.AUTH_JWKS_URL),
      issuer: parseStringOrNull(env.AUTH_ISSUER),
      audience: parseStringOrNull(env.AUTH_AUDIENCE),
      devAuthEnabled: parseBoolean(env.DEV_AUTH_ENABLED),
    },
  };
}