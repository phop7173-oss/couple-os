import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { Server, type Socket } from "socket.io";
import { chatMessageRequestSchema, idSchema, nowIso, type ChatMessage } from "@couple-os/shared";
import {
  mediaTransferAcceptPayloadSchema,
  mediaTransferRequestPayloadSchema,
  mediaTransferStateUpdatePayloadSchema,
  pingPayloadSchema,
  playbackUpdatePayloadSchema,
  roomJoinPayloadSchema,
  webrtcSignalPayloadSchema,
  type ClientToServerEvents,
  type InterServerEvents,
  type RoomJoinResult,
  type ServerToClientEvents,
  type SocketData,
} from "@couple-os/contracts";
import type { CoupleStore, MovieDateStore } from "@couple-os/db";
import { resolveAuthMode } from "../auth/mode";
import type { TokenVerifier } from "../auth/types";
import type { AuthConfig } from "../config";
import { DEV_USER_HEADER } from "../plugins/auth";
import { movieDateRoom, type RoomKey } from "./rooms";
import { RoomPresenceTracker } from "./presence";
import { PlaybackStateManager } from "./playback";
import { MediaTransferCoordinator } from "./signaling";

export interface RealtimeOptions {
  auth: AuthConfig;
  /**
   * Active token verifier when a managed provider is configured. `null` in
   * dev or closed modes, where bearer tokens are never verified.
   */
  verifier: TokenVerifier | null;
  corsOrigin: string[];
  movieDates: MovieDateStore;
  /** When provided, room joins require an ACTIVE couple (Milestone 1). */
  couples?: CoupleStore;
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
  // CORS mirrors the HTTP API (see buildApp): an explicit `CORS_ORIGIN`
  // allow-list restricts which browser origins may open a websocket (the
  // production fail-closed posture). An empty list — the documented
  // local-development default — reflects the requesting origin instead, so
  // the Expo web client (any local port) can establish the realtime
  // connection in the browser. `origin: true` reflects the request origin.
  const socketCors: { origin: string[] | true } = {
    origin: options.corsOrigin.length === 0 ? true : options.corsOrigin,
  };
  const io = new Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>(
    app.server,
    {
      cors: socketCors,
      // Signaling/control only — movie bytes never transit this server.
      // Cap frame size well below the 1 MB default (largest legitimate
      // payload is a bounded SDP offer) as defense in depth.
      maxHttpBufferSize: 262_144,
    },
  );

  const mode = resolveAuthMode(options.auth);
  const presence = new RoomPresenceTracker();
  const playback = new PlaybackStateManager();
  const transfers = new MediaTransferCoordinator(options.movieDates);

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
      let user: { id: string } | null;
      try {
        user = await verifier.verify(raw);
      } catch {
        next(new Error("authentication failed"));
        return;
      }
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
        socket.data.user = { id: parsed.data, provider: "dev" };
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
      // COUPLE-023C: EVERY client payload is runtime-validated against the
      // shared contract schemas (with bounds) before it can touch state,
      // ack callbacks are type-guarded, and handlers cannot throw into the
      // socket layer. TypeScript types alone do not stop a malformed or
      // hostile client: previously `payload.roomKey` / `payload.position`
      // etc. were trusted verbatim, so garbage could corrupt playback
      // state or crash a handler with an unhandled rejection.
      const reject = (event: string): void => {
        app.log.warn({ event, socketId: socket.id }, "rejected malformed realtime payload");
      };

      socket.on("ping", (payload, ack) => {
        try {
          if (!pingPayloadSchema.safeParse(payload).success) {
            reject("ping");
            return;
          }
          if (typeof ack === "function") {
            ack({ serverTime: nowIso() });
          }
        } catch (error) {
          app.log.error({ err: error, event: "ping" }, "realtime handler failed");
        }
      });

      socket.on("room:join", (payload, ack) => {
        void (async () => {
          const parsed = roomJoinPayloadSchema.safeParse(payload);
          if (!parsed.success) {
            reject("room:join");
            if (typeof ack === "function") {
              const rawKey = (payload as { roomKey?: unknown } | null)?.roomKey;
              ack({
                status: "rejected",
                roomKey:
                  typeof rawKey === "string" && rawKey.length <= 128 ? rawKey : "invalid",
              });
            }
            return;
          }
          const roomKey = parsed.data.roomKey;
          const result = await joinMovieDateRoom(socket, options.movieDates, options.couples, presence, roomKey);
          // Attach the room's current playback state on successful join so
          // reconnecting clients can resync playback immediately.
          if (result.status === "joined") {
            result.playbackState = playback.getState(roomKey);
          }
          if (typeof ack === "function") {
            ack(result);
          }
          // When the join succeeded, broadcast the updated presence so every
          // socket in the room (including the new one) shares the same view.
          if (result.status === "joined" && result.presence !== undefined) {
            socket.to(movieDateRoom(roomKey)).emit("room:presence", result.presence);
          }
        })().catch((error: unknown) => {
          app.log.error({ err: error, event: "room:join" }, "realtime handler failed");
          if (typeof ack === "function") {
            try {
              ack({ status: "rejected", roomKey: "invalid" });
            } catch {
              // Ack itself failed; nothing further can be signalled.
            }
          }
        });
      });

      socket.on("playback:update", (payload) => {
        try {
          const parsed = playbackUpdatePayloadSchema.safeParse(payload);
          if (!parsed.success) {
            reject("playback:update");
            return;
          }
          const update = parsed.data;
          const userId = socket.data.user?.id;
          if (userId === undefined) {
            return;
          }
          // Verify the socket is in the room (membership was validated on
          // room:join). The Socket.IO room membership is the runtime check.
          const roomKey = movieDateRoom(update.movieDateId);
          if (!socket.rooms.has(roomKey)) {
            return;
          }
          const before = playback.getState(update.movieDateId);
          const newState = playback.update(update.movieDateId, {
            status: update.status,
            position: update.position,
            kind: update.kind,
            baseRevision: update.baseRevision,
          });
          if (newState.revision === before.revision) {
            return; // stale drift dropped; nothing to broadcast
          }
          io.to(roomKey).emit("playback:state", {
            movieDateId: update.movieDateId,
            state: newState,
          });
        } catch (error) {
          app.log.error({ err: error, event: "playback:update" }, "realtime handler failed");
        }
      });

      socket.on("chat:message", (payload, ack) => {
        try {
        // The ack follows the existing ping/room:join pattern so the sender
        // gets an honest sent/rejected result. Guard it at runtime: a raw
        // client may emit without an ack callback.
        const reply = typeof ack === "function" ? ack : () => undefined;
        const userId = socket.data.user?.id;
        if (userId === undefined) {
          reply({ status: "rejected", reason: "unauthorized" });
          return;
        }
        // Runtime-validate the untrusted payload (non-empty trimmed text,
        // max length). Unknown fields — including any client-claimed
        // sender identity — are stripped by the schema and never trusted.
        const parsed = chatMessageRequestSchema.safeParse(payload);
        if (!parsed.success) {
          reply({ status: "rejected", reason: "invalid_message" });
          return;
        }
        // Same room-membership authorization as playback:update: membership
        // was validated against the couple on room:join, and the Socket.IO
        // room set is the runtime check. This scopes chat to the authorized
        // Movie Date room and prevents cross-couple leakage.
        const roomKey = movieDateRoom(parsed.data.movieDateId);
        if (!socket.rooms.has(roomKey)) {
          reply({ status: "rejected", reason: "unauthorized" });
          return;
        }
        // Server-generated id/timestamp and server-derived sender identity.
        // Chat is ephemeral: nothing is persisted, and the payload is text
        // only — no media, URI, path, or local metadata is transmitted.
        const message: ChatMessage = {
          id: randomUUID(),
          movieDateId: parsed.data.movieDateId,
          senderId: userId,
          content: parsed.data.content,
          createdAt: nowIso(),
          ...(parsed.data.clientMessageId !== undefined
            ? { clientMessageId: parsed.data.clientMessageId }
            : {}),
        };
        io.to(roomKey).emit("chat:message", message);
        reply({ status: "sent", message });
        } catch (error) {
          app.log.error({ err: error, event: "chat:message" }, "realtime handler failed");
        }
      });


      socket.on("transfer:request", (payload) => {
        const parsed = mediaTransferRequestPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          reject("transfer:request");
          return;
        }
        const request = parsed.data;
        void transfers
          .request(socket, request)
          .then((result) => {
            if (result.ok) {
              // Notify the creator a receiver wants the fixed media, including
              // the receiver's transfer id so the creator accepts THAT session.
              const roomKey = movieDateRoom(request.movieDateId);
              socket.to(roomKey).emit("transfer:state", {
                movieDateId: request.movieDateId,
                fromRole: "receiver",
                transferId: request.transferId,
                state: "signaling",
              });
            }
          })
          .catch((error: unknown) => {
            app.log.error({ err: error, event: "transfer:request" }, "realtime handler failed");
          });
      });

      socket.on("transfer:accept", (payload) => {
        const parsed = mediaTransferAcceptPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          reject("transfer:accept");
          return;
        }
        const accept = parsed.data;
        void transfers
          .accept(socket, accept)
          .then((result) => {
            if (result.ok && result.relayTo && result.relayPayload) {
              const target = io.sockets.sockets.get(result.relayTo);
              if (target !== undefined && target.rooms.has(movieDateRoom(accept.movieDateId))) {
                target.emit("transfer:accepted", {
                  movieDateId: accept.movieDateId,
                  transferId: result.relayPayload.transferId,
                  mediaId: result.relayPayload.mediaId,
                  metadata: {
                    filename: result.relayPayload.metadata.filename,
                    mimeType: result.relayPayload.metadata.mimeType,
                    size: result.relayPayload.metadata.size,
                    totalChunks: result.relayPayload.metadata.totalChunks,
                  },
                });
              }
            }
          })
          .catch((error: unknown) => {
            app.log.error({ err: error, event: "transfer:accept" }, "realtime handler failed");
          });
      });

      socket.on("transfer:state", (payload) => {
        const parsed = mediaTransferStateUpdatePayloadSchema.safeParse(payload);
        if (!parsed.success) {
          reject("transfer:state");
          return;
        }
        void transfers.stateUpdate(io, socket, parsed.data).catch((error: unknown) => {
          app.log.error({ err: error, event: "transfer:state" }, "realtime handler failed");
        });
      });

      socket.on("webrtc:signal", (payload) => {
        const parsed = webrtcSignalPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          reject("webrtc:signal");
          return;
        }
        void transfers.signal(io, socket, parsed.data).catch((error: unknown) => {
          app.log.error({ err: error, event: "webrtc:signal" }, "realtime handler failed");
        });
      });

      socket.on("disconnect", () => {
        try {
          transfers.cleanupSocket(socket.id);
          for (const { roomKey, presentUserIds } of presence.removeSocket(socket.id)) {
            const movieDateId = movieDateIdOf(roomKey);
            if (movieDateId !== null) {
              io.to(roomKey).emit("room:presence", { movieDateId, presentUserIds });
            }
          }
        } catch (error) {
          app.log.error({ err: error, event: "disconnect" }, "realtime handler failed");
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
  couples: CoupleStore | undefined,
  presence: RoomPresenceTracker,
  movieDateId: string,
): Promise<RoomJoinResult> {
  const userId = socket.data.user?.id;
  if (userId === undefined) {
    return { status: "rejected", roomKey: movieDateId };
  }
  let allowed = await movieDates.isMember({ id: movieDateId, userId });
  if (allowed && couples !== undefined) {
    // Milestone 1: stale partner fields are not enough — the caller must
    // still belong to the ACTIVE couple that owns this Movie Date.
    const [record, couple] = await Promise.all([
      movieDates.getById(movieDateId),
      couples.getForUser(userId),
    ]);
    allowed =
      record !== null &&
      couple !== null &&
      couple.status === "ACTIVE" &&
      ((couple.partnerAId === record.partnerAId && couple.partnerBId === record.partnerBId) ||
        (couple.partnerAId === record.partnerBId && couple.partnerBId === record.partnerAId)) &&
      (record.coupleId === null || record.coupleId === couple.id);
  }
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