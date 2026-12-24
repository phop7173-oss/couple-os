import { z } from "zod";
import {
  chatMessageRequestSchema,
  chatMessageSchema,
  idSchema,
  isoTimestampSchema,
  mediaTransferAcceptSchema,
  mediaTransferRequestSchema,
  mediaTransferStateBroadcastSchema,
  mediaTransferStateUpdateSchema,
  movieDateViewSchema,
  playbackStateSchema,
  roomPresenceSchema,
  webrtcSignalRelaySchema,
  webrtcSignalSchema,
} from "@couple-os/shared";
import type {
  HouseActionBroadcast,
  HouseActionRequest,
  HouseActionResult,
  HouseInviteBroadcast,
  HouseInviteRequest,
  HouseInviteResponse,
  HouseJoinResult,
  HouseStateBroadcast,
  HouseStateUpdate,
} from "./house-realtime";

export const pingPayloadSchema = z.object({
  clientTime: isoTimestampSchema,
});

export type PingPayload = z.infer<typeof pingPayloadSchema>;

export const pongPayloadSchema = z.object({
  serverTime: isoTimestampSchema,
});

export type PongPayload = z.infer<typeof pongPayloadSchema>;

export const roomJoinPayloadSchema = z.object({
  // The room key is a Movie Date id; anything else is malformed.
  roomKey: idSchema,
});

export type RoomJoinPayload = z.infer<typeof roomJoinPayloadSchema>;

export const roomJoinResultSchema = z.object({
  status: z.enum(["joined", "rejected"]),
  roomKey: z.string().min(1).max(128),
  /** Present on rejection when the socket exceeded its rate limit (M2). */
  reason: z.enum(["rate_limited"]).optional(),
  /**
   * Present only on a successful join. Carries the room's current shared
   * presence so a joining (or reconnecting) socket can resync room state
   * immediately instead of waiting for the next presence change.
   */
  presence: roomPresenceSchema.optional(),
  /**
   * Present only on a successful join. Carries the room's current
   * authoritative playback state so a reconnecting client can resync
   * playback immediately without waiting for the next playback:state event.
   */
  playbackState: playbackStateSchema.optional(),
});

export type RoomJoinResult = z.infer<typeof roomJoinResultSchema>;

/**
 * Emitted to every socket in a Movie Date room whenever a partner enters or
 * leaves the room (join, disconnect). Carries the authoritative presence set
 * so both partners render the same shared session state.
 */
export const roomPresenceUpdatedPayloadSchema = roomPresenceSchema;

export type RoomPresenceUpdatedPayload = z.infer<typeof roomPresenceUpdatedPayloadSchema>;

/**
 * Emitted to every socket in the Movie Date room whenever a partner's
 * readiness changes. Payloads carry the full authoritative view so
 * clients render server state instead of local event deltas.
 */
export const readinessUpdatedPayloadSchema = z.object({
  movieDateId: idSchema,
  state: movieDateViewSchema,
});

export type ReadinessUpdatedPayload = z.infer<typeof readinessUpdatedPayloadSchema>;

/**
 * Emitted to every socket in the Movie Date room when the date is started.
 */
export const dateStartedPayloadSchema = z.object({
  movieDateId: idSchema,
  state: movieDateViewSchema,
});

export type DateStartedPayload = z.infer<typeof dateStartedPayloadSchema>;

/**
 * Emitted to every socket in the Movie Date room when the fixed media source
 * is established (creator selected media). Carries the full authoritative
 * view so the partner learns the fixed media identity/metadata immediately,
 * including via realtime.
 */
export const mediaSourceUpdatedPayloadSchema = z.object({
  movieDateId: idSchema,
  state: movieDateViewSchema,
});

export type MediaSourceUpdatedPayload = z.infer<typeof mediaSourceUpdatedPayloadSchema>;

/**
 * A client emits this when the local user performs a playback action
 * (play, pause, seek). The server validates membership, merges it into the
 * authoritative room state, and broadcasts the result.
 */
export const playbackUpdatePayloadSchema = z.object({
  movieDateId: idSchema,
  status: z.enum(["playing", "paused"]),
  // Seconds into the movie; 7 days is a generous sanity bound.
  position: z.number().min(0).max(604_800),
  /**
   * COUPLE-023C: `intent` = deliberate play/pause/seek; `drift` = periodic
   * position report. Drift never changes status and is dropped when stale
   * (see `baseRevision`), so it cannot override a partner's deliberate
   * pause/seek. Absent = intent (older clients).
   */
  kind: z.enum(["intent", "drift"]).optional(),
  /** Last shared revision the sender had seen when emitting (drift guard). */
  baseRevision: z.number().int().min(0).max(1_000_000_000).optional(),
});

export type PlaybackUpdatePayload = z.infer<typeof playbackUpdatePayloadSchema>;

/**
 * Emitted to every socket in the Movie Date room whenever the authoritative
 * playback state changes. The payload carries the full state so clients can
 * render idempotently regardless of event order.
 */
export const playbackStateUpdatedPayloadSchema = z.object({
  movieDateId: idSchema,
  state: playbackStateSchema,
});

export type PlaybackStateUpdatedPayload = z.infer<typeof playbackStateUpdatedPayloadSchema>;

/**
 * Media-transfer (COUPLE-023B) realtime payloads.
 *
 * WebRTC signaling (offer/answer/ICE) and transfer-control state flow over the
 * existing authenticated Socket.IO infrastructure, but movie BYTES do not. The
 * server relays signaling and transfer state to the correct authorized partner;
 * the actual media payload moves over a peer WebRTC DataChannel.
 */
export const mediaTransferRequestPayloadSchema = mediaTransferRequestSchema;
export type MediaTransferRequestPayload = z.infer<typeof mediaTransferRequestPayloadSchema>;

export const mediaTransferAcceptPayloadSchema = mediaTransferAcceptSchema;
export type MediaTransferAcceptPayload = z.infer<typeof mediaTransferAcceptPayloadSchema>;

export const mediaTransferStateUpdatePayloadSchema = mediaTransferStateUpdateSchema;
export type MediaTransferStateUpdatePayload = z.infer<typeof mediaTransferStateUpdatePayloadSchema>;

export const mediaTransferStateBroadcastPayloadSchema = mediaTransferStateBroadcastSchema;
export type MediaTransferStateBroadcastPayload = z.infer<
  typeof mediaTransferStateBroadcastPayloadSchema
>;

/**
 * Server → client: the creator accepted a media-transfer request and supplies
 * the real client-side file metadata (size/totalChunks/filename/mimeType) the
 * receiver uses for progress, completion, resume and verification. Carries no
 * movie bytes or local paths.
 */
export const mediaTransferAcceptedPayloadSchema = z.object({
  movieDateId: idSchema,
  transferId: idSchema,
  mediaId: idSchema,
  metadata: z.object({
    filename: z.string().min(1).max(255),
    mimeType: z.string().min(1).max(120),
    size: z.number().int().min(0).max(1_099_511_627_776),
    totalChunks: z.number().int().min(1).max(4_194_304),
  }),
});
export type MediaTransferAcceptedPayload = z.infer<typeof mediaTransferAcceptedPayloadSchema>;

export const webrtcSignalPayloadSchema = webrtcSignalSchema;
export type WebRtcSignalPayload = z.infer<typeof webrtcSignalPayloadSchema>;

export const webrtcSignalRelayPayloadSchema = webrtcSignalRelaySchema;
export type WebRtcSignalRelayPayload = z.infer<typeof webrtcSignalRelayPayloadSchema>;

/**
 * Movie Date chat (COUPLE-024) realtime payloads.
 *
 * Chat is live-session-only and room-scoped: a client emits `chat:message`
 * for a Movie Date room it has already joined (membership was authorized on
 * `room:join`), and the server broadcasts the message to that room only.
 * The broadcast's id/timestamp are server-generated and its sender identity
 * is server-derived; nothing is persisted and no history is replayed.
 */
export const chatMessagePayloadSchema = chatMessageRequestSchema;
export type ChatMessagePayload = z.infer<typeof chatMessagePayloadSchema>;

export const chatMessageBroadcastPayloadSchema = chatMessageSchema;
export type ChatMessageBroadcastPayload = z.infer<
  typeof chatMessageBroadcastPayloadSchema
>;

/**
 * Acknowledgement for a client `chat:message` emit, following the existing
 * ack pattern (`ping`, `room:join`). On success it carries the exact
 * broadcast message so the sender can reconcile/dedupe; on rejection it
 * carries a safe reason and nothing was broadcast.
 */
export const chatMessageResultSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("sent"),
    message: chatMessageSchema,
  }),
  z.object({
    status: z.literal("rejected"),
    reason: z.enum(["unauthorized", "invalid_message", "rate_limited"]),
  }),
]);

export type ChatMessageResult = z.infer<typeof chatMessageResultSchema>;

/**
 * Milestone 2 — Realtime Networking Core: couple-scoped events v1.
 *
 * A couple is exactly two partners. The server resolves the couple from
 * authenticated membership — clients never supply a couple id as proof of
 * membership — and only sockets joined to that couple's room receive its
 * presence and events (partner-only; a third user gets nothing).
 *
 * Persisted couple events form an append-only log with a per-couple
 * monotonic `seq`. Clients reconnect with `couple:join { lastSeq }` and the
 * server replays what they missed (bounded, with an explicit `gap` flag
 * when replay cannot be complete). Client-generated `clientEventId`s make
 * sends idempotent: a resend returns the original event, never a duplicate.
 * The `v: 1` envelope versions the wire shape for forward compatibility.
 */

/** Bounded, namespaced event type, e.g. `session.ping`, `dashboard.note`. */
export const coupleEventTypeSchema = z
  .string()
  .regex(/^[a-z][a-z0-9_.-]{0,63}$/);

export type CoupleEventType = z.infer<typeof coupleEventTypeSchema>;

/** Hard cap on a couple-event payload, measured as serialized JSON bytes. */
export const COUPLE_EVENT_PAYLOAD_MAX_BYTES = 8192;

/**
 * Couple-event payload: a plain JSON object with a hard size cap. Payloads
 * are data for the two partners only — never media bytes or local paths.
 */
export const coupleEventPayloadSchema = z
  .record(z.string(), z.unknown())
  .refine(
    (payload) => {
      try {
        return JSON.stringify(payload).length <= COUPLE_EVENT_PAYLOAD_MAX_BYTES;
      } catch {
        return false;
      }
    },
    { message: `payload exceeds ${COUPLE_EVENT_PAYLOAD_MAX_BYTES} bytes` },
  );

export type CoupleEventPayload = z.infer<typeof coupleEventPayloadSchema>;

/** One persisted entry of a couple's event log, as broadcast and replayed. */
export const coupleEventEnvelopeSchema = z.object({
  v: z.literal(1),
  coupleId: idSchema,
  /** Per-couple monotonic sequence, assigned by the server at append. */
  seq: z.number().int().min(1).max(2_147_483_647),
  type: coupleEventTypeSchema,
  /** Server-derived actor identity; never client-claimed. */
  actorUserId: idSchema,
  payload: coupleEventPayloadSchema,
  /** Idempotency id supplied by the sending client, echoed for dedupe. */
  clientEventId: idSchema.optional(),
  createdAt: isoTimestampSchema,
});

export type CoupleEventEnvelope = z.infer<typeof coupleEventEnvelopeSchema>;

/** One partner's live presence. Partner-only: never exposed to third users. */
export const partnerPresenceSchema = z.object({
  userId: idSchema,
  /** True while at least one authenticated socket for this user is live. */
  online: z.boolean(),
  /** Distinct live devices (sockets without a device id count singly). */
  deviceCount: z.number().int().min(0).max(64),
  /** Last time the user's final socket disconnected; null if never seen. */
  lastSeenAt: isoTimestampSchema.nullable(),
});

export type PartnerPresence = z.infer<typeof partnerPresenceSchema>;

/** Authoritative presence snapshot for both partners of one couple. */
export const couplePresenceSchema = z.object({
  v: z.literal(1),
  coupleId: idSchema,
  partners: z.tuple([partnerPresenceSchema, partnerPresenceSchema]),
});

export type CouplePresence = z.infer<typeof couplePresenceSchema>;

/**
 * Client → server: join my couple's room and replay events after `lastSeq`
 * (the highest seq this client has durably applied; omit/0 for a fresh
 * client). The couple is resolved from membership, never from the payload.
 */
export const coupleJoinPayloadSchema = z.object({
  lastSeq: z.number().int().min(0).max(2_147_483_647).optional(),
});

export type CoupleJoinPayload = z.infer<typeof coupleJoinPayloadSchema>;

/**
 * Ack for `couple:join`. On success it carries the presence snapshot, the
 * bounded replay of missed events in seq order, and `gap: true` when the
 * replay is not the complete continuation of `lastSeq` (log pruned below
 * `lastSeq`, replay truncated at the server cap, or `lastSeq` ahead of the
 * server) so the client knows to resync instead of trusting continuity.
 */
export const coupleJoinResultSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("joined"),
    coupleId: idSchema,
    presence: couplePresenceSchema,
    latestSeq: z.number().int().min(0).max(2_147_483_647),
    replay: z.array(coupleEventEnvelopeSchema),
    gap: z.boolean(),
  }),
  z.object({
    status: z.literal("rejected"),
    reason: z.enum(["no_active_couple", "rate_limited", "invalid_request", "server_error"]),
  }),
]);

export type CoupleJoinResult = z.infer<typeof coupleJoinResultSchema>;

/**
 * Client → server: append one event to my couple's log. Only accepted from
 * a socket that has joined the couple room; `clientEventId` is required so
 * retries are idempotent.
 */
export const coupleEventRequestSchema = z.object({
  type: coupleEventTypeSchema,
  payload: coupleEventPayloadSchema,
  clientEventId: idSchema,
});

export type CoupleEventRequest = z.infer<typeof coupleEventRequestSchema>;

/** Ack for `couple:event`: the persisted envelope, or an honest rejection. */
export const coupleEventResultSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("sent"),
    event: coupleEventEnvelopeSchema,
  }),
  z.object({
    status: z.literal("rejected"),
    reason: z.enum(["unauthorized", "invalid_event", "rate_limited", "server_error"]),
  }),
]);

export type CoupleEventResult = z.infer<typeof coupleEventResultSchema>;

/**
 * The type-safe Socket.IO event maps used by both the server
 * (`new Server<ClientToServerEvents, ServerToClientEvents, ...>`) and the
 * mobile client (`io<ClientToServerEvents, ServerToClientEvents>(...)`).
 * Event names and payloads are declared once here.
 */
export interface ClientToServerEvents {
  ping: (payload: PingPayload, ack: (result: PongPayload) => void) => void;
  "room:join": (payload: RoomJoinPayload, ack: (result: RoomJoinResult) => void) => void;
  "playback:update": (payload: PlaybackUpdatePayload) => void;
  "chat:message": (
    payload: ChatMessagePayload,
    ack: (result: ChatMessageResult) => void,
  ) => void;
  "transfer:request": (payload: MediaTransferRequestPayload) => void;
  "transfer:accept": (payload: MediaTransferAcceptPayload) => void;
  "transfer:state": (payload: MediaTransferStateUpdatePayload) => void;
  "webrtc:signal": (payload: WebRtcSignalPayload) => void;
  "couple:join": (
    payload: CoupleJoinPayload,
    ack: (result: CoupleJoinResult) => void,
  ) => void;
  "couple:event": (
    payload: CoupleEventRequest,
    ack: (result: CoupleEventResult) => void,
  ) => void;
  /** House M2: join house sync, ack carries resync snapshot. */
  "house:join": (ack: (result: HouseJoinResult) => void) => void;
  /** House M2: ephemeral hero state (throttled, not persisted). */
  "house:state": (payload: HouseStateUpdate) => void;
  /** House M2: partner action/reaction, receiver-mode gated server-side. */
  "house:action": (
    payload: HouseActionRequest,
    ack: (result: HouseActionResult) => void,
  ) => void;
  "house:invite": (
    payload: HouseInviteRequest,
    ack: (result: HouseActionResult) => void,
  ) => void;
  "house:invite-response": (
    payload: HouseInviteResponse,
    ack: (result: HouseActionResult) => void,
  ) => void;
}

export interface ServerToClientEvents {
  pong: (payload: PongPayload) => void;
  "readiness:updated": (payload: ReadinessUpdatedPayload) => void;
  "date:started": (payload: DateStartedPayload) => void;
  "media:updated": (payload: MediaSourceUpdatedPayload) => void;
  "room:presence": (payload: RoomPresenceUpdatedPayload) => void;
  "playback:state": (payload: PlaybackStateUpdatedPayload) => void;
  "chat:message": (payload: ChatMessageBroadcastPayload) => void;
  "transfer:state": (payload: MediaTransferStateBroadcastPayload) => void;
  "transfer:accepted": (payload: MediaTransferAcceptedPayload) => void;
  "webrtc:signal": (payload: WebRtcSignalRelayPayload) => void;
  /** A persisted couple event, broadcast to the couple room (incl. sender). */
  "couple:event": (payload: CoupleEventEnvelope) => void;
  /** Partner presence changed; sent to the couple room only. */
  "presence:update": (payload: CouplePresence) => void;
  /** House M2: partner live character state (couple room only). */
  "house:state": (payload: HouseStateBroadcast) => void;
  /** House M2: validated partner action/reaction broadcast. */
  "house:action": (payload: HouseActionBroadcast) => void;
  /** House M2: shared-action invite / accept / ignore broadcast. */
  "house:invite": (payload: HouseInviteBroadcast) => void;
}

export interface InterServerEvents {
  // Reserved for server-to-server events (e.g. a future Redis pub/sub bus).
  [event: string]: never;
}

export interface SocketData {
  user?: { id: string; provider?: string; displayName?: string };
  /**
   * Registered device this socket is bound to (Milestone 2). Present only
   * when the handshake carried a `deviceId` the server validated as an
   * active device of the authenticated user; revoking that device
   * disconnects exactly these sockets.
   */
  deviceId?: string;
  /** Couple room this socket has joined via `couple:join`, if any. */
  coupleId?: string;
}