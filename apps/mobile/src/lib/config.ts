import Constants from "expo-constants";
import { resolveApiUrl } from "./apiUrl";
import { buildIceServers, type IceServerConfig } from "./iceConfig";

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

/**
 * ICE servers for the Movie Date WebRTC media transfer (COUPLE-023C).
 *
 * Each variable is referenced literally so Expo inlines it at build time.
 * STUN defaults to a public server (see `iceConfig.ts`); TURN — required
 * for symmetric-NAT/CGNAT pairs where STUN alone cannot connect — is only
 * used when its URLs, username and credential are all provided through the
 * environment. TURN credentials must never be committed to the repo; note
 * `EXPO_PUBLIC_*` values ship inside the app bundle, so use short-lived /
 * scoped TURN credentials from your TURN provider, not a master secret.
 */
export const webrtcIceServers: IceServerConfig[] = buildIceServers({
  EXPO_PUBLIC_WEBRTC_STUN_URLS: process.env.EXPO_PUBLIC_WEBRTC_STUN_URLS,
  EXPO_PUBLIC_WEBRTC_TURN_URLS: process.env.EXPO_PUBLIC_WEBRTC_TURN_URLS,
  EXPO_PUBLIC_WEBRTC_TURN_USERNAME: process.env.EXPO_PUBLIC_WEBRTC_TURN_USERNAME,
  EXPO_PUBLIC_WEBRTC_TURN_CREDENTIAL: process.env.EXPO_PUBLIC_WEBRTC_TURN_CREDENTIAL,
});
