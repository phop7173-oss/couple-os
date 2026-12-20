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
  /**
   * Expected `azp` (authorized party) claim when the provider sends one
   * (Clerk). Checked only when present — native tokens may omit it, so
   * issuer pinning remains the binding check.
   */
  authorizedParty: string | null;
  /** Runtime environment; `production` makes dev auth impossible. */
  environment: string;
}

export interface PushConfig {
  /**
   * Expo push dispatch is opt-in (`EXPO_PUSH_ENABLED=true`): it only works
   * once the mobile app ships `expo-notifications` with EAS/FCM/APNs
   * credentials. While disabled the dispatcher reports `disabled` honestly
   * and never fakes a send (Milestone 2).
   */
  enabled: boolean;
  /** Optional Expo access token (enhanced push security). Secret; env only. */
  accessToken: string | null;
}

export interface ServerConfig {
  host: string;
  port: number;
  logLevel: "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";
  corsOrigin: string[];
  databaseUrl: string | undefined;
  auth: AuthConfig;
  push: PushConfig;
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
  const environment = env.NODE_ENV ?? "development";
  const devAuthEnabled = parseBoolean(env.DEV_AUTH_ENABLED);
  // Supabase Auth (chosen 2026-12-20): setting SUPABASE_URL to the project
  // URL (https://<project-ref>.supabase.co) derives the standard Supabase
  // issuer/JWKS/audience. Explicit AUTH_* values always win, so the generic
  // OIDC seam stays usable for any provider. No service-role key is needed
  // for token verification and none is read here.
  const supabaseUrl = parseStringOrNull(env.SUPABASE_URL)?.replace(/\/+$/, "") ?? null;
  if (supabaseUrl !== null) {
    let parsed: URL;
    try {
      parsed = new URL(supabaseUrl);
    } catch {
      throw new Error("SUPABASE_URL must be a valid URL (https://<project-ref>.supabase.co)");
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("SUPABASE_URL must use http or https");
    }
    if (environment === "production" && parsed.protocol !== "https:") {
      throw new Error("SUPABASE_URL must use https in production");
    }
  }
  const supabaseIssuer = supabaseUrl === null ? null : `${supabaseUrl}/auth/v1`;
  const jwksUrl =
    parseStringOrNull(env.AUTH_JWKS_URL) ??
    (supabaseIssuer === null ? null : `${supabaseIssuer}/.well-known/jwks.json`);
  const issuer = parseStringOrNull(env.AUTH_ISSUER) ?? supabaseIssuer;
  const audience =
    parseStringOrNull(env.AUTH_AUDIENCE) ?? (supabaseUrl === null ? null : "authenticated");
  const provider =
    parseStringOrNull(env.AUTH_PROVIDER) ?? (supabaseUrl === null ? null : "supabase");
  // Fail closed: dev impersonation must be impossible in production, and a
  // production token verifier without issuer pinning would accept tokens
  // from any tenant of the same provider.
  if (environment === "production" && devAuthEnabled) {
    throw new Error("DEV_AUTH_ENABLED must never be enabled in production");
  }
  if (environment === "production" && jwksUrl !== null && issuer === null) {
    throw new Error("AUTH_ISSUER is required in production when AUTH_JWKS_URL is set");
  }
  if (environment === "production" && jwksUrl !== null && !jwksUrl.startsWith("https://")) {
    throw new Error("AUTH_JWKS_URL must use https in production");
  }
  return {
    host: env.HOST ?? "0.0.0.0",
    port: parsePort(env.PORT),
    logLevel: parseLogLevel(env.LOG_LEVEL),
    corsOrigin: parseCorsOrigin(env.CORS_ORIGIN),
    databaseUrl: env.DATABASE_URL === "" ? undefined : env.DATABASE_URL,
    auth: {
      provider,
      jwksUrl,
      issuer,
      audience,
      devAuthEnabled,
      authorizedParty: parseStringOrNull(env.AUTH_AUTHORIZED_PARTY),
      environment,
    },
    push: {
      enabled: parseBoolean(env.EXPO_PUSH_ENABLED),
      accessToken: parseStringOrNull(env.EXPO_ACCESS_TOKEN),
    },
  };
}