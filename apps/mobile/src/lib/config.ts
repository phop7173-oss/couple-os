export const apiUrl: string = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8080";

/**
 * Whether the development-only identity header is sent. This mirrors the
 * server's `DEV_AUTH_ENABLED` opt-in: the server only honors the header when
 * dev auth is enabled and no managed-auth provider is configured. The mobile
 * app is a development harness; production apps will obtain a provider token
 * and send it as a bearer token instead.
 */
export const devAuthEnabled: boolean = process.env.EXPO_PUBLIC_DEV_AUTH_ENABLED !== "false";