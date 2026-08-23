import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@couple-os/contracts";
import { apiUrl, devAuthEnabled } from "./config";

export type MovieDateSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * Opens a typed Socket.IO connection to the Couple OS backend.
 *
 * In development the server resolves the socket's identity from
 * `auth.devUser` (dev auth, an explicit server-side opt-in). The server is
 * the single source of truth: readiness and start events carry full
 * authoritative snapshots.
 */
export function connectMovieDateSocket(devUser: string): MovieDateSocket {
  return io(apiUrl, {
    transports: ["websocket"],
    auth: devAuthEnabled ? { devUser } : {},
  });
}