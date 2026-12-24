import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { Server, type Socket } from "socket.io";
import { chatMessageRequestSchema, idSchema, nowIso, type ChatMessage } from "@couple-os/shared";
import {
  coupleEventRequestSchema,
  coupleJoinPayloadSchema,
  houseActionRequestSchema,
  houseInviteRequestSchema,
  houseInviteResponseSchema,
  houseStateUpdateSchema,
  mediaTransferAcceptPayloadSchema,
  mediaTransferRequestPayloadSchema,
  mediaTransferStateUpdatePayloadSchema,
  pingPayloadSchema,
  playbackUpdatePayloadSchema,
  roomJoinPayloadSchema,
  webrtcSignalPayloadSchema,
  type ClientToServerEvents,
  type CoupleEventEnvelope,
  type InterServerEvents,
  type RoomJoinResult,
  type ServerToClientEvents,
  type SocketData,
} from "@couple-os/contracts";
import type {
  ConnectionStore,
  CoupleEventRecord,
  CoupleStore,
  MovieDateStore,
  RealtimeStore,
} from "@couple-os/db";
import { resolveAuthMode } from "../auth/mode";
import type { TokenVerifier } from "../auth/types";
import type { AuthConfig } from "../config";
import { DEV_USER_HEADER } from "../plugins/auth";
import { coupleRoom, movieDateRoom, type RoomKey } from "./rooms";
import { CouplePresenceTracker, RoomPresenceTracker } from "./presence";
import {
  DEFAULT_RATE_LIMITS,
  SocketRateLimiter,
  type RateLimitDecision,
  type RateLimitRule,
  type RateLimitedEvent,
} from "./rate-limit";
import type { PushDispatcher } from "../push";
import { PlaybackStateManager } from "./playback";
import { HouseStateManager } from "./house";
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
  /**
   * Milestone 2: validates handshake `deviceId` bindings against the
   * user's active devices. A socket presenting a deviceId is rejected
   * when this is not wired (fail closed).
   */
  connection?: ConnectionStore;
  /** Milestone 2: couple event log + push registrations. */
  realtimeStore?: RealtimeStore;
  /** Milestone 2: wake-push dispatch for offline partners. */
  pushDispatcher?: PushDispatcher;
  /** Per-event rate-limit overrides (tests use tiny limits). */
  rateLimits?: Partial<Record<RateLimitedEvent, RateLimitRule>>;
  /** Max events returned in one `couple:join` replay. Default 200. */
  replayLimit?: number;
}

/** Default cap on one `couple:join` replay batch. */
export const COUPLE_REPLAY_LIMIT = 200;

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
  const couplePresence = new CouplePresenceTracker();
  /** coupleId -> [partnerAId, partnerBId], learned on couple:join. */
  const couplePartners = new Map<string, [string, string]>();
  const playback = new PlaybackStateManager();
  const transfers = new MediaTransferCoordinator(options.movieDates);
  const house = new HouseStateManager();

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

  // Milestone 2 device binding: a handshake may carry `deviceId` (the
  // registered device row id). When present it must name an ACTIVE device
  // of the authenticated user — a revoked or foreign device cannot open a
  // socket, and revoking a device later disconnects exactly its sockets.
  // Absent deviceId stays allowed for older/web clients.
  io.use(async (socket: RealtimeSocket, next: (err?: Error) => void) => {
    const raw = (socket.handshake.auth as Record<string, unknown>).deviceId;
    if (raw === undefined || raw === null || raw === "") {
      next();
      return;
    }
    const parsed = idSchema.safeParse(raw);
    const userId = socket.data.user?.id;
    if (!parsed.success || userId === undefined || options.connection === undefined) {
      next(new Error("device revoked"));
      return;
    }
    try {
      const device = await options.connection.getActiveDevice(userId, parsed.data);
      if (device === null) {
        next(new Error("device revoked"));
        return;
      }
      socket.data.deviceId = device.id;
      next();
    } catch (error) {
      app.log.error({ err: error }, "device binding check failed");
      next(new Error("device revoked"));
    }
  });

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

      if (socket.data.user !== undefined) {
        couplePresence.register(
          socket.id,
          socket.data.user.id,
          socket.data.deviceId ?? null,
        );
      }

      // Per-socket rate limiting (Milestone 2): over-limit events are
      // dropped with a rate_limited ack where one exists; sustained abuse
      // (>3x the limit in a window) disconnects the socket.
      const limiter = new SocketRateLimiter({
        ...DEFAULT_RATE_LIMITS,
        ...options.rateLimits,
      });
      const checkRate = (event: RateLimitedEvent): RateLimitDecision =>
        limiter.check(event);
      const punishAbuse = (event: string, decision: RateLimitDecision): void => {
        if (decision.abuse) {
          app.log.warn(
            { event, socketId: socket.id, userId: socket.data.user?.id },
            "disconnecting socket for realtime rate-limit abuse",
          );
          socket.disconnect(true);
        }
      };

      socket.on("ping", (payload, ack) => {
        const decision = checkRate("ping");
        if (!decision.allowed) {
          punishAbuse("ping", decision);
          return;
        }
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
        const decision = checkRate("room:join");
        if (!decision.allowed) {
          if (typeof ack === "function") {
            const rawKey = (payload as { roomKey?: unknown } | null)?.roomKey;
            ack({
              status: "rejected",
              roomKey:
                typeof rawKey === "string" && rawKey.length <= 128 ? rawKey : "invalid",
              reason: "rate_limited",
            });
          }
          punishAbuse("room:join", decision);
          return;
        }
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
        const decision = checkRate("playback:update");
        if (!decision.allowed) {
          punishAbuse("playback:update", decision);
          return;
        }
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
        const decision = checkRate("chat:message");
        if (!decision.allowed) {
          if (typeof ack === "function") {
            ack({ status: "rejected", reason: "rate_limited" });
          }
          punishAbuse("chat:message", decision);
          return;
        }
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
        const decision = checkRate("transfer:request");
        if (!decision.allowed) {
          punishAbuse("transfer:request", decision);
          return;
        }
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
        const decision = checkRate("transfer:accept");
        if (!decision.allowed) {
          punishAbuse("transfer:accept", decision);
          return;
        }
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
        const decision = checkRate("transfer:state");
        if (!decision.allowed) {
          punishAbuse("transfer:state", decision);
          return;
        }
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
        const decision = checkRate("webrtc:signal");
        if (!decision.allowed) {
          punishAbuse("webrtc:signal", decision);
          return;
        }
        const parsed = webrtcSignalPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          reject("webrtc:signal");
          return;
        }
        void transfers.signal(io, socket, parsed.data).catch((error: unknown) => {
          app.log.error({ err: error, event: "webrtc:signal" }, "realtime handler failed");
        });
      });


      // --- Milestone 2: couple room, presence, event log -----------------
      // The couple is always resolved from authenticated membership; the
      // client never supplies a couple id. Only sockets joined to the
      // couple room receive its presence/events (partner-only isolation).
      socket.on("couple:join", (payload, ack) => {
        const reply = typeof ack === "function" ? ack : () => undefined;
        const decision = checkRate("couple:join");
        if (!decision.allowed) {
          reply({ status: "rejected", reason: "rate_limited" });
          punishAbuse("couple:join", decision);
          return;
        }
        void (async () => {
          const rawPayload =
            typeof payload === "object" && payload !== null ? payload : {};
          const parsed = coupleJoinPayloadSchema.safeParse(rawPayload);
          if (!parsed.success) {
            reject("couple:join");
            reply({ status: "rejected", reason: "invalid_request" });
            return;
          }
          const userId = socket.data.user?.id;
          if (
            userId === undefined ||
            options.couples === undefined ||
            options.realtimeStore === undefined
          ) {
            reply({ status: "rejected", reason: "no_active_couple" });
            return;
          }
          const couple = await options.couples.getForUser(userId);
          if (couple === null || couple.status !== "ACTIVE") {
            reply({ status: "rejected", reason: "no_active_couple" });
            return;
          }
          const lastSeq = parsed.data.lastSeq ?? 0;
          const replayLimit = options.replayLimit ?? COUPLE_REPLAY_LIMIT;
          const [bounds, replayRecords] = await Promise.all([
            options.realtimeStore.seqBounds(couple.id),
            options.realtimeStore.listEventsAfter(couple.id, lastSeq, replayLimit),
          ]);
          const replay = replayRecords.map(toEnvelope);
          const lastReplaySeq = replay[replay.length - 1]?.seq;
          const gap =
            lastSeq > bounds.latest ||
            (bounds.earliest !== null && lastSeq < bounds.earliest - 1) ||
            (lastReplaySeq !== undefined && lastReplaySeq < bounds.latest);
          await socket.join(coupleRoom(couple.id));
          socket.data.coupleId = couple.id;
          couplePartners.set(couple.id, [couple.partnerAId, couple.partnerBId]);
          const snapshot = couplePresence.snapshot(
            couple.id,
            couple.partnerAId,
            couple.partnerBId,
          );
          reply({
            status: "joined",
            coupleId: couple.id,
            presence: snapshot,
            latestSeq: bounds.latest,
            replay,
            gap,
          });
          io.to(coupleRoom(couple.id)).emit("presence:update", snapshot);
        })().catch((error: unknown) => {
          app.log.error({ err: error, event: "couple:join" }, "realtime handler failed");
          try {
            reply({ status: "rejected", reason: "server_error" });
          } catch {
            // Ack itself failed; nothing further can be signalled.
          }
        });
      });

      socket.on("couple:event", (payload, ack) => {
        const reply = typeof ack === "function" ? ack : () => undefined;
        const decision = checkRate("couple:event");
        if (!decision.allowed) {
          reply({ status: "rejected", reason: "rate_limited" });
          punishAbuse("couple:event", decision);
          return;
        }
        void (async () => {
          const parsed = coupleEventRequestSchema.safeParse(payload);
          if (!parsed.success) {
            reject("couple:event");
            reply({ status: "rejected", reason: "invalid_event" });
            return;
          }
          const userId = socket.data.user?.id;
          const coupleId = socket.data.coupleId;
          if (
            userId === undefined ||
            coupleId === undefined ||
            !socket.rooms.has(coupleRoom(coupleId)) ||
            options.couples === undefined ||
            options.realtimeStore === undefined
          ) {
            reply({ status: "rejected", reason: "unauthorized" });
            return;
          }
          // Re-verify ACTIVE membership on every append: a disconnected
          // ex-partner keeps no write access through a stale room join.
          const couple = await options.couples.getForUser(userId);
          if (couple === null || couple.status !== "ACTIVE" || couple.id !== coupleId) {
            await socket.leave(coupleRoom(coupleId));
            socket.data.coupleId = undefined;
            reply({ status: "rejected", reason: "unauthorized" });
            return;
          }
          const { event, created } = await options.realtimeStore.appendEvent({
            id: randomUUID(),
            coupleId,
            type: parsed.data.type,
            actorUserId: userId,
            payload: parsed.data.payload,
            clientEventId: parsed.data.clientEventId,
          });
          const envelope = toEnvelope(event);
          if (created) {
            io.to(coupleRoom(coupleId)).emit("couple:event", envelope);
            const partnerId =
              couple.partnerAId === userId ? couple.partnerBId : couple.partnerAId;
            if (!couplePresence.isOnline(partnerId)) {
              void dispatchWakePush(app, options, partnerId, envelope).catch(
                (error: unknown) => {
                  app.log.error({ err: error }, "wake push dispatch failed");
                },
              );
            }
          }
          reply({ status: "sent", event: envelope });
        })().catch((error: unknown) => {
          app.log.error({ err: error, event: "couple:event" }, "realtime handler failed");
          try {
            reply({ status: "rejected", reason: "server_error" });
          } catch {
            // Ack itself failed; nothing further can be signalled.
          }
        });
      });


      // --- House Integration M2: realtime character sync ----------------
      // Same authorization as couple:event: authenticated socket, joined
      // couple room, ACTIVE membership re-verified for durable actions.
      // Sender identity is server-derived; couple resolved from
      // membership, never client-supplied. Position/action state is
      // ephemeral (not persisted); mode/action/invite go to the durable
      // couple event log for replay. Receiver-mode gating is enforced
      // here, not trusted to the client.
      const houseContext = async (): Promise<
        | { userId: string; coupleId: string; partnerId: string }
        | null
      > => {
        const userId = socket.data.user?.id;
        const coupleId = socket.data.coupleId;
        if (
          userId === undefined ||
          coupleId === undefined ||
          !socket.rooms.has(coupleRoom(coupleId)) ||
          options.couples === undefined
        ) {
          return null;
        }
        const couple = await options.couples.getForUser(userId);
        if (couple === null || couple.status !== "ACTIVE" || couple.id !== coupleId) {
          await socket.leave(coupleRoom(coupleId));
          socket.data.coupleId = undefined;
          return null;
        }
        return {
          userId,
          coupleId,
          partnerId:
            couple.partnerAId === userId ? couple.partnerBId : couple.partnerAId,
        };
      };

      socket.on("house:join", (ack) => {
        const reply = typeof ack === "function" ? ack : () => undefined;
        const decision = checkRate("house:join");
        if (!decision.allowed) {
          reply({ status: "rejected", reason: "rate_limited" });
          punishAbuse("house:join", decision);
          return;
        }
        void (async () => {
          const ctx = await houseContext();
          if (ctx === null) {
            reply({ status: "rejected", reason: "no_active_couple" });
            return;
          }
          reply({
            status: "joined",
            snapshot: house.snapshot(ctx.coupleId, nowIso()),
          });
        })().catch((error: unknown) => {
          app.log.error({ err: error, event: "house:join" }, "realtime handler failed");
          try { reply({ status: "rejected", reason: "server_error" }); } catch { /* ack failed */ }
        });
      });

      socket.on("house:state", (payload) => {
        const decision = checkRate("house:state");
        if (!decision.allowed) {
          punishAbuse("house:state", decision);
          return;
        }
        void (async () => {
          const parsed = houseStateUpdateSchema.safeParse(payload);
          if (!parsed.success) {
            reject("house:state");
            return;
          }
          const userId = socket.data.user?.id;
          const coupleId = socket.data.coupleId;
          if (
            userId === undefined ||
            coupleId === undefined ||
            !socket.rooms.has(coupleRoom(coupleId))
          ) {
            return;
          }
          const previousMode = house.modeOf(coupleId, userId);
          const broadcast = house.updateState(coupleId, userId, parsed.data, nowIso());
          socket.to(coupleRoom(coupleId)).emit("house:state", broadcast);
          // Mode is durable: append to the couple log on change only, so
          // replay/snapshot rebuild receiver gating after reconnect.
          if (parsed.data.mode !== previousMode && options.realtimeStore !== undefined) {
            const { event, created } = await options.realtimeStore.appendEvent({
              id: randomUUID(),
              coupleId,
              type: "house.mode",
              actorUserId: userId,
              payload: { mode: parsed.data.mode, roomId: parsed.data.roomId },
              clientEventId: `house-mode-${randomUUID()}`,
            });
            if (created) io.to(coupleRoom(coupleId)).emit("couple:event", toEnvelope(event));
          }
        })().catch((error: unknown) => {
          app.log.error({ err: error, event: "house:state" }, "realtime handler failed");
        });
      });

      socket.on("house:action", (payload, ack) => {
        const reply = typeof ack === "function" ? ack : () => undefined;
        const decision = checkRate("house:action");
        if (!decision.allowed) {
          reply({ status: "rejected", reason: "rate_limited" });
          punishAbuse("house:action", decision);
          return;
        }
        void (async () => {
          const parsed = houseActionRequestSchema.safeParse(payload);
          if (!parsed.success) {
            reject("house:action");
            reply({ status: "rejected", reason: "invalid_action" });
            return;
          }
          const ctx = await houseContext();
          if (ctx === null || options.realtimeStore === undefined) {
            reply({ status: "rejected", reason: "unauthorized" });
            return;
          }
          const { action, params, clientEventId } = parsed.data;
          if (!house.canReceive(ctx.coupleId, ctx.partnerId, action)) {
            reply({
              status: "rejected",
              reason: "receiver_mode",
              receiverMode: house.modeOf(ctx.coupleId, ctx.partnerId),
            });
            return;
          }
          const { event, created } = await options.realtimeStore.appendEvent({
            id: randomUUID(),
            coupleId: ctx.coupleId,
            type: "house.action",
            actorUserId: ctx.userId,
            payload: { action, ...(params !== undefined ? { params } : {}) },
            clientEventId,
          });
          const broadcast = {
            v: 1 as const,
            action,
            ...(params !== undefined ? { params } : {}),
            actorUserId: ctx.userId,
            clientEventId,
            createdAt: event.createdAt,
          };
          if (created) {
            io.to(coupleRoom(ctx.coupleId)).emit("house:action", broadcast);
            io.to(coupleRoom(ctx.coupleId)).emit("couple:event", toEnvelope(event));
          }
          reply({ status: "sent", event: broadcast });
        })().catch((error: unknown) => {
          app.log.error({ err: error, event: "house:action" }, "realtime handler failed");
          try { reply({ status: "rejected", reason: "server_error" }); } catch { /* ack failed */ }
        });
      });

      socket.on("house:invite", (payload, ack) => {
        const reply = typeof ack === "function" ? ack : () => undefined;
        const decision = checkRate("house:action");
        if (!decision.allowed) {
          reply({ status: "rejected", reason: "rate_limited" });
          punishAbuse("house:invite", decision);
          return;
        }
        void (async () => {
          const parsed = houseInviteRequestSchema.safeParse(payload);
          if (!parsed.success) {
            reject("house:invite");
            reply({ status: "rejected", reason: "invalid_action" });
            return;
          }
          const ctx = await houseContext();
          if (ctx === null || options.realtimeStore === undefined) {
            reply({ status: "rejected", reason: "unauthorized" });
            return;
          }
          const inviteId = randomUUID();
          const { event, created } = await options.realtimeStore.appendEvent({
            id: inviteId,
            coupleId: ctx.coupleId,
            type: "house.invite",
            actorUserId: ctx.userId,
            payload: { kind: parsed.data.kind, inviteId },
            clientEventId: parsed.data.clientEventId,
          });
          const broadcast = {
            v: 1 as const,
            inviteId: event.id,
            kind: parsed.data.kind,
            fromUserId: ctx.userId,
            createdAt: event.createdAt,
          };
          if (created) {
            house.addInvite(ctx.coupleId, broadcast);
            io.to(coupleRoom(ctx.coupleId)).emit("house:invite", broadcast);
            io.to(coupleRoom(ctx.coupleId)).emit("couple:event", toEnvelope(event));
          }
          reply({
            status: "sent",
            event: {
              v: 1 as const,
              action: `invite.${parsed.data.kind}`,
              actorUserId: ctx.userId,
              clientEventId: parsed.data.clientEventId,
              createdAt: event.createdAt,
            },
          });
        })().catch((error: unknown) => {
          app.log.error({ err: error, event: "house:invite" }, "realtime handler failed");
          try { reply({ status: "rejected", reason: "server_error" }); } catch { /* ack failed */ }
        });
      });

      socket.on("house:invite-response", (payload, ack) => {
        const reply = typeof ack === "function" ? ack : () => undefined;
        const decision = checkRate("house:action");
        if (!decision.allowed) {
          reply({ status: "rejected", reason: "rate_limited" });
          punishAbuse("house:invite-response", decision);
          return;
        }
        void (async () => {
          const parsed = houseInviteResponseSchema.safeParse(payload);
          if (!parsed.success) {
            reject("house:invite-response");
            reply({ status: "rejected", reason: "invalid_action" });
            return;
          }
          const ctx = await houseContext();
          if (ctx === null || options.realtimeStore === undefined) {
            reply({ status: "rejected", reason: "unauthorized" });
            return;
          }
          const invite = house.resolveInvite(ctx.coupleId, parsed.data.inviteId, ctx.userId);
          if (invite === null) {
            reply({ status: "rejected", reason: "invalid_action" });
            return;
          }
          const { event, created } = await options.realtimeStore.appendEvent({
            id: randomUUID(),
            coupleId: ctx.coupleId,
            type: "house.invite-response",
            actorUserId: ctx.userId,
            payload: {
              inviteId: invite.inviteId,
              kind: invite.kind,
              response: parsed.data.response,
            },
            clientEventId: parsed.data.clientEventId,
          });
          if (created) {
            io.to(coupleRoom(ctx.coupleId)).emit("house:invite", {
              ...invite,
              response: parsed.data.response,
              responderUserId: ctx.userId,
              createdAt: event.createdAt,
            });
            io.to(coupleRoom(ctx.coupleId)).emit("couple:event", toEnvelope(event));
          }
          reply({
            status: "sent",
            event: {
              v: 1 as const,
              action: `invite.${parsed.data.response}`,
              actorUserId: ctx.userId,
              clientEventId: parsed.data.clientEventId,
              createdAt: event.createdAt,
            },
          });
        })().catch((error: unknown) => {
          app.log.error({ err: error, event: "house:invite-response" }, "realtime handler failed");
          try { reply({ status: "rejected", reason: "server_error" }); } catch { /* ack failed */ }
        });
      });

      socket.on("disconnect", () => {
        try {
          transfers.cleanupSocket(socket.id);
          couplePresence.unregister(socket.id);
          const joinedCoupleId = socket.data.coupleId;
          if (joinedCoupleId !== undefined) {
            const partners = couplePartners.get(joinedCoupleId);
            if (partners !== undefined) {
              io.to(coupleRoom(joinedCoupleId)).emit(
                "presence:update",
                couplePresence.snapshot(joinedCoupleId, partners[0], partners[1]),
              );
            }
          }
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
/** Maps a persisted log entry to the v1 wire envelope. */
function toEnvelope(record: CoupleEventRecord): CoupleEventEnvelope {
  return {
    v: 1,
    coupleId: record.coupleId,
    seq: record.seq,
    type: record.type,
    actorUserId: record.actorUserId,
    payload: record.payload,
    ...(record.clientEventId !== null
      ? { clientEventId: record.clientEventId }
      : {}),
    createdAt: record.createdAt,
  };
}

/**
 * Wake push for an offline partner after a couple event is appended.
 * Generic title/body plus routing data only — event payload content never
 * transits the push provider. Tokens Expo reports as unregistered are
 * revoked so they are not retried forever.
 */
async function dispatchWakePush(
  app: FastifyInstance,
  options: RealtimeOptions,
  partnerId: string,
  envelope: CoupleEventEnvelope,
): Promise<void> {
  if (options.realtimeStore === undefined || options.pushDispatcher === undefined) {
    return;
  }
  const registrations = await options.realtimeStore.listActivePushTokens(partnerId);
  if (registrations.length === 0) {
    return;
  }
  const result = await options.pushDispatcher.dispatch({
    tokens: registrations.map((registration) => registration.token),
    title: "Couple OS",
    body: "New activity from your partner",
    data: { type: "couple.event", coupleId: envelope.coupleId, seq: envelope.seq },
  });
  app.log.info(
    {
      pushStatus: result.status,
      attempted: result.attempted,
      accepted: result.accepted,
      coupleId: envelope.coupleId,
      seq: envelope.seq,
    },
    "wake push dispatch finished",
  );
  for (const token of result.invalidTokens) {
    await options.realtimeStore.revokePushToken(partnerId, token);
  }
}
