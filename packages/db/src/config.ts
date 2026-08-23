export interface DatabaseConnectionConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string | null;
  ssl: boolean;
}

/**
 * Parses a PostgreSQL connection string into a typed connection config.
 *
 * Returns `null` when the URL is absent, malformed, or not a PostgreSQL
 * URL. This is a pure function so the Drizzle foundation can be reasoned
 * about and tested without a live database.
 */
export function parseDatabaseUrl(raw: string | undefined): DatabaseConnectionConfig | null {
  if (raw === undefined || raw.trim() === "") {
    return null;
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }

  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    return null;
  }

  const port = url.port === "" ? 5432 : Number(url.port);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    return null;
  }

  const database = url.pathname.replace(/^\//, "") || "postgres";

  return {
    host: url.hostname,
    port,
    database,
    user: url.username === "" ? "" : decodeURIComponent(url.username),
    password: url.password === "" ? null : decodeURIComponent(url.password),
    ssl: url.searchParams.get("sslmode") === "require",
  };
}