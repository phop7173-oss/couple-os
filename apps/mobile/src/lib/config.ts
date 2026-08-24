import Constants from "expo-constants";
import { resolveApiUrl } from "./apiUrl";

/**
 * Backend base URL for this app session.
 *
 * `EXPO_PUBLIC_API_URL` is the configurable source and always wins when set.
 * Without it, a physical device in Expo Go reaches the LAN backend through
 * the address of the machine serving the bundle (the packager host) instead
 * of its own loopback; web and simulator sessions use the local default.
 * No personal LAN IP is hardcoded anywhere in the client.
 */
export const apiUrl: string = resolveApiUrl({
  configuredUrl: process.env.EXPO_PUBLIC_API_URL,
  hostUri: Constants.expoConfig?.hostUri ?? null,
});

/**
 * Whether the development-only identity header is sent. This mirrors the
 * server's `DEV_AUTH_ENABLED` opt-in: the server only honors the header when
 * dev auth is enabled and no managed-auth provider is configured. The mobile
 * app is a development harness; production apps will obtain a provider token
 * and send it as a bearer token instead.
 */
export const devAuthEnabled: boolean = process.env.EXPO_PUBLIC_DEV_AUTH_ENABLED !== "false";
