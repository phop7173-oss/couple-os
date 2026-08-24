/**
 * Pure development backend URL resolution.
 *
 * `EXPO_PUBLIC_API_URL` is always the explicit, configurable source and wins
 * whenever it is set. Without it, a physical device running Expo Go derives
 * the backend from the packager host that served this bundle — the LAN address
 * of the development machine — because "localhost" on the device points at the
 * phone itself, not at the LAN backend. Sessions without such a host (web
 * browsers, simulators sharing the machine's loopback) use the local default.
 *
 * No personal LAN IP is ever hardcoded; the derived host always comes from
 * the running Expo session or explicit configuration.
 */

/** Port the Couple OS backend listens on during development. */
export const DEV_BACKEND_PORT = "8080";

/** Loopback default for sessions on the backend's own machine. */
export const LOCAL_API_FALLBACK = `http://localhost:${DEV_BACKEND_PORT}`;

export interface ResolveApiUrlInput {
  /** Raw value of EXPO_PUBLIC_API_URL (undefined when unset). */
  configuredUrl?: string | null;
  /** Expo packager/debugger host, e.g. "192.168.1.20:8081". */
  hostUri?: string | null;
}

/**
 * Extracts the hostname from an Expo host URI ("scheme://host:port/path").
 * Returns null when no usable hostname is present. IPv6 literals keep their
 * brackets so the result can be embedded in a URL directly.
 */
export function normalizeExpoHostUri(hostUri?: string | null): string | null {
  if (typeof hostUri !== "string") {
    return null;
  }
  let rest = hostUri.trim();
  if (rest === "") {
    return null;
  }
  const scheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.exec(rest);
  if (scheme !== null) {
    rest = rest.slice(scheme[0].length);
  }
  const pathStart = rest.search(/[/?#]/);
  if (pathStart >= 0) {
    rest = rest.slice(0, pathStart);
  }
  if (rest.startsWith("[")) {
    const closing = rest.indexOf("]");
    if (closing === -1) {
      return null;
    }
    const literal = rest.slice(0, closing + 1);
    return literal === "[]" ? null : literal;
  }
  const colon = rest.indexOf(":");
  const host = (colon >= 0 ? rest.slice(0, colon) : rest).trim();
  return host === "" ? null : host;
}

/**
 * Resolves the backend base URL for the current session:
 * 1. explicit `EXPO_PUBLIC_API_URL` (trimmed, trailing slash removed),
 * 2. the Expo Go packager host's LAN address on the dev backend port,
 * 3. the local loopback fallback.
 */
export function resolveApiUrl(input: ResolveApiUrlInput): string {
  const configured = input.configuredUrl?.trim();
  if (configured !== undefined && configured !== "") {
    return configured.endsWith("/") ? configured.slice(0, -1) : configured;
  }
  const host = normalizeExpoHostUri(input.hostUri);
  if (host !== null) {
    return `http://${host}:${DEV_BACKEND_PORT}`;
  }
  return LOCAL_API_FALLBACK;
}
