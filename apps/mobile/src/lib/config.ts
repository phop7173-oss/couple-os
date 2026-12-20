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
 * Supabase Auth configuration (chosen over Clerk on 2026-12-20; see
 * docs/SUPABASE-SETUP.md). The project URL and anon/publishable key are
 * public client configuration and ship in the bundle; the service-role /
 * secret key and database password must NEVER enter the app or the repo.
 * Each variable is referenced literally so Expo inlines it at build time.
 */
export const supabaseUrl: string | null =
  process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "") || null;
export const supabaseAnonKey: string | null =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() || null;

/** True when Supabase Auth is configured for this build. */
export const supabaseConfigured: boolean = supabaseUrl !== null && supabaseAnonKey !== null;

/**
 * Legacy generic provider configuration (Milestone 1 seam). Kept so older
 * local builds keep their mode resolution; Supabase is the provider now.
 */
export const authProvider: string | null = supabaseConfigured
  ? "supabase"
  : process.env.EXPO_PUBLIC_AUTH_PROVIDER?.trim() || null;
export const authPublishableKey: string | null =
  process.env.EXPO_PUBLIC_AUTH_PUBLISHABLE_KEY?.trim() || null;

/** True when a managed provider is configured for this build. */
export const providerAuthConfigured: boolean =
  supabaseConfigured || (authProvider !== null && authPublishableKey !== null);

/**
 * Whether the development-only identity header is sent. Explicit opt-in
 * only (`EXPO_PUBLIC_DEV_AUTH_ENABLED=true`), and never when a managed
 * provider is configured — mirroring the server, which ignores the header
 * in token mode and refuses dev auth in production.
 */
export const devAuthEnabled: boolean =
  !providerAuthConfigured && process.env.EXPO_PUBLIC_DEV_AUTH_ENABLED === "true";

export type MobileAuthMode = "provider" | "dev" | "unconfigured";

export const mobileAuthMode: MobileAuthMode = providerAuthConfigured
  ? "provider"
  : devAuthEnabled
    ? "dev"
    : "unconfigured";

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
