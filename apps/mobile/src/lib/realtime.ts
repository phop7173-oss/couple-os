import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@couple-os/contracts";
import { apiUrl, devAuthEnabled } from "./config";
import { getAccessToken } from "./session";

export type MovieDateSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * Opens a typed Socket.IO connection to the Couple OS backend.
 *
 * With a managed provider, the socket presents the current access token
 * (`auth.token`), verified server-side against the provider JWKS on every
 * connect/reconnect — fetch a fresh token per connection, never cache one
 * (Clerk tokens live ~60s). In development the server resolves identity
 * from `auth.devUser` (explicit server-side opt-in only).
 */
export function connectMovieDateSocket(devUser: string): MovieDateSocket {
  const token = getAccessToken();
  return io(apiUrl, {
    transports: ["websocket"],
    auth:
      token !== null && token !== ""
        ? { token }
        : devAuthEnabled
          ? { devUser }
          : {},
  });
}