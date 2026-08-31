import type { FastifyInstance } from "fastify";
import { Server, type Socket } from "socket.io";
import { idSchema, nowIso } from "@couple-os/shared";
import type {
  ClientToServerEvents,
  InterServerEvents,
  RoomJoinResult,
  ServerToClientEvents,
  SocketData,
} from "@couple-os/contracts";
import type { MovieDateStore } from "@couple-os/db";
import { resolveAuthMode } from "../auth/mode";
import type { TokenVerifier } from "../auth/types";
import type { AuthConfig } from "../config";
import { DEV_USER_HEADER } from "../plugins/auth";
import { movieDateRoom, type RoomKey } from "./rooms";
import { RoomPresenceTracker } from "./presence";

export interface RealtimeOptions {
  auth: AuthConfig;
  /**
   * Active token verifier when a managed provider is configured. `null` in
   * dev or closed modes, where bearer tokens are never verified.
   */
  verifier: TokenVerifier | null;
  corsOrigin: string[];
  movieDates: MovieDateStore;
}

export type RealtimeServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

type RealtimeSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

/**
 * Attaches the Socket.IO realtime server to the Fastify HTTP server.
 *
 * The server is constructed with the shared typed event maps, so event
 * names and payloads are checked against the mobile client at compile
 * time. Connections are authenticated the same way as HTTP requests:
 *
 * - token mode — `socket.handshake.auth.token` is verified against the
 *   provider JWKS; unverified connections are rejected.
 * - dev mode — socket identity comes from the development-only `devUser`
 *   handshake field (explicit opt-in only).
 * - closed mode — all connections are rejected with
 *   "authentication not configured".
 *
 * Movie Date rooms are authorized: a socket can only join a date's room
 * after the server confirms the socket's user is one of the partners.
 */
export function registerRealtime(app: FastifyInstance, options: RealtimeOptions): RealtimeServer {
  const io = new Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>(
    app.server,
    {
      cors: { origin: options.corsOrigin },
    },
  );

  const mode = resolveAuthMode(options.auth);
  const presence = new RoomPresenceTracker();

  if (mode === "token") {
    if (options.verifier === null) {
      throw new Error("AUTH_JWKS_URL is set but no token verifier was provided");
    }
    const verifier = options.verifier;
    io.use(async (socket: RealtimeSocket, next: (err?: Error) => void) => {
      const raw = (socket.handshake.auth as Record<string, unknown>).token;
      if (typeof raw !== "string" || raw === "") {
        next(new Error("authentication required"));
        return;
      }
      const user = await verifier.verify(raw);
      if (user === null) {
        next(new Error("authentication failed"));
        return;
      }
      socket.data.user = user;
      next();
    });
  } else if (mode === "dev") {
    app.log.warn(
      "Socket.IO is using DEV AUTH: socket identity comes from the `devUser` handshake field " +
        `(honoring '${DEV_USER_HEADER}'). Never use this outside local development.`,
    );
    io.use((socket: RealtimeSocket, next: (err?: Error) => void) => {
      const raw = (socket.handshake.auth as Record<string, unknown>).devUser;
      const parsed = idSchema.safeParse(typeof raw === "string" ? raw : "");
      if (parsed.success) {
        socket.data.user = { id: parsed.data };
        next();
      } else {
        next(new Error("devUser identity required"));
      }
    });
  } else {
    app.log.warn(
      "No managed-auth provider is configured and dev auth is disabled. " +
        "Socket.IO rejects all connections until AUTH_JWKS_URL (or DEV_AUTH_ENABLED) is configured.",
    );
    io.use((_socket: RealtimeSocket, next: (err?: Error) => void) => {
      next(new Error("authentication not configured"));
    });
  }

  io.on(
    "connection",
    (socket: Socket<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>) => {
      socket.on("ping", (_payload, ack) => {
        ack({ serverTime: nowIso() });
      });

      socket.on("room:join", async (payload, ack) => {
        const result = await joinMovieDateRoom(socket, options.movieDates, presence, payload.roomKey);
        ack(result);
        // When the join succeeded, broadcast the updated presence so every
        // socket in the room (including the new one) shares the same view.
        if (result.status === "joined" && result.presence !== undefined) {
          socket.to(movieDateRoom(payload.roomKey)).emit("room:presence", result.presence);
        }
      });

      socket.on("disconnect", () => {
        for (const { roomKey, presentUserIds } of presence.removeSocket(socket.id)) {
          const movieDateId = movieDateIdOf(roomKey);
          if (movieDateId !== null) {
            io.to(roomKey).emit("room:presence", { movieDateId, presentUserIds });
          }
        }
      });
    },
  );

  app.addHook("onClose", async () => {
    io.close();
  });

  return io;
}

async function joinMovieDateRoom(
  socket: Socket<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>,
  movieDates: MovieDateStore,
  presence: RoomPresenceTracker,
  movieDateId: string,
): Promise<RoomJoinResult> {
  const userId = socket.data.user?.id;
  if (userId === undefined) {
    return { status: "rejected", roomKey: movieDateId };
  }
  const allowed = await movieDates.isMember({ id: movieDateId, userId });
  if (allowed) {
    await socket.join(movieDateRoom(movieDateId));
    presence.join(socket.id, movieDateRoom(movieDateId), userId);
    return {
      status: "joined",
      roomKey: movieDateId,
      presence: { movieDateId, presentUserIds: presence.snapshot(movieDateRoom(movieDateId)) },
    };
  }
  return { status: "rejected", roomKey: movieDateId };
}

/**
 * Extracts the Movie Date id from a room key of the form
 * `movie-date:<id>`. Returns null for any other room shape.
 */
function movieDateIdOf(roomKey: RoomKey): string | null {
  const prefix = "movie-date:";
  if (!roomKey.startsWith(prefix)) {
    return null;
  }
  const id = roomKey.slice(prefix.length);
  return id === "" ? null : id;
}