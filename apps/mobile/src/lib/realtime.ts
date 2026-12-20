import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@couple-os/contracts";
import { apiUrl, devAuthEnabled } from "./config";
import { getAccessToken, getRegisteredDeviceId } from "./session";

export type MovieDateSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Same typed socket; couple-scoped events ride the one connection. */
export type CoupleSocket = MovieDateSocket;

/**
 * Opens a typed Socket.IO connection to the Couple OS backend.
 *
 * With a managed provider, the socket presents the current access token
 * (`auth.token`), verified server-side against the provider JWKS on every
 * connect/reconnect — fetch a fresh token per connection, never cache one
 * (Clerk tokens live ~60s). In development the server resolves identity
 * from `auth.devUser` (explicit server-side opt-in only).
 *
 * Milestone 2: the handshake also carries `auth.deviceId` — the registered
 * server device id for this installation — when one is known, so the
 * server binds the socket to that device (a revoked device is rejected,
 * and revoking it disconnects exactly this phone's sockets). Pass
 * `deviceId: null` to connect unbound; omit it to use the registry.
 */
export function connectMovieDateSocket(
  devUser: string,
  options: { deviceId?: string | null } = {},
): MovieDateSocket {
  const token = getAccessToken();
  const deviceId =
    options.deviceId === undefined ? getRegisteredDeviceId() : options.deviceId;
  const identity =
    token !== null && token !== ""
      ? { token }
      : devAuthEnabled
        ? { devUser }
        : {};
  return io(apiUrl, {
    transports: ["websocket"],
    auth: {
      ...identity,
      ...(deviceId !== null && deviceId !== "" ? { deviceId } : {}),
    },
  });
}

/**
 * Opens the couple-scoped realtime connection (presence + event log).
 * Same authenticated, device-bound socket as Movie Date; the caller then
 * drives `couple:join` replay via `CoupleRealtimeClient`.
 */
export function connectCoupleSocket(
  devUser: string,
  options: { deviceId?: string | null } = {},
): CoupleSocket {
  return connectMovieDateSocket(devUser, options);
}
