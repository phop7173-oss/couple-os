import type { DevicePlatform } from "@couple-os/shared";
import type {
  RegisterPushTokenResponse,
  RevokePushTokenResponse,
} from "@couple-os/contracts";
import { registerPushToken, revokePushToken } from "./api";
import { getRegisteredDeviceId } from "./session";

/**
 * Milestone 2 push registration seam — honest "not configured" state.
 *
 * `expo-notifications` is NOT yet a dependency, and adding a native module
 * blindly (without an EAS project id, Android FCM credentials and, for
 * iOS, APNs credentials) would produce tokens that can never deliver.
 * So this module does not pretend to obtain a token: `getExpoPushToken`
 * reports `not_configured`, and the server-side registration API is wired
 * and ready for the day the native side lands.
 *
 * Enabling steps (docs/MILESTONE-2-REALTIME-CORE.md):
 * 1. `npx expo install expo-notifications`, add its config plugin.
 * 2. EAS project id in app config; FCM (Android) / APNs (iOS) credentials
 *    via `eas credentials`.
 * 3. Request notification permission, read the Expo push token with
 *    `Notifications.getExpoPushTokenAsync({ projectId })`, then call
 *    `registerPushTokenWithServer` below.
 * 4. Set `EXPO_PUSH_ENABLED=true` on the server.
 */

export type PushTokenState =
  | { status: "not_configured"; reason: string }
  | { status: "available"; token: string };

export const PUSH_NOT_CONFIGURED_REASON =
  "expo-notifications is not installed yet; push tokens cannot be obtained on this build.";

/**
 * Obtains this installation's Expo push token. Until expo-notifications
 * and EAS/FCM/APNs credentials are configured this honestly reports
 * `not_configured` instead of fabricating a token.
 */
export async function getExpoPushToken(): Promise<PushTokenState> {
  return { status: "not_configured", reason: PUSH_NOT_CONFIGURED_REASON };
}

/**
 * Registers an obtained Expo push token with the server, bound to the
 * signed-in user and (by default) this installation's registered device,
 * so device revocation also revokes the token.
 */
export async function registerPushTokenWithServer(
  token: string,
  platform: DevicePlatform,
  deviceId: string | null = getRegisteredDeviceId(),
  devUser = "",
): Promise<RegisterPushTokenResponse> {
  return registerPushToken(
    {
      token,
      platform,
      ...(deviceId !== null ? { deviceId } : {}),
    },
    devUser,
  );
}

/** Revokes this installation's push token on the server (e.g. sign-out). */
export async function unregisterPushTokenWithServer(
  token: string,
  devUser = "",
): Promise<RevokePushTokenResponse> {
  return revokePushToken(token, devUser);
}
