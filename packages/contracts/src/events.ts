import { z } from "zod";
import {
  idSchema,
  isoTimestampSchema,
  movieDateViewSchema,
  roomPresenceSchema,
} from "@couple-os/shared";

export const pingPayloadSchema = z.object({
  clientTime: isoTimestampSchema,
});

export type PingPayload = z.infer<typeof pingPayloadSchema>;

export const pongPayloadSchema = z.object({
  serverTime: isoTimestampSchema,
});

export type PongPayload = z.infer<typeof pongPayloadSchema>;

export const roomJoinPayloadSchema = z.object({
  roomKey: z.string().min(1).max(128),
});

export type RoomJoinPayload = z.infer<typeof roomJoinPayloadSchema>;

export const roomJoinResultSchema = z.object({
  status: z.enum(["joined", "rejected"]),
  roomKey: z.string().min(1).max(128),
  /**
   * Present only on a successful join. Carries the room's current shared
   * presence so a joining (or reconnecting) socket can resync room state
   * immediately instead of waiting for the next presence change.
   */
  presence: roomPresenceSchema.optional(),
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
 * The type-safe Socket.IO event maps used by both the server
 * (`new Server<ClientToServerEvents, ServerToClientEvents, ...>`) and the
 * mobile client (`io<ClientToServerEvents, ServerToClientEvents>(...)`).
 * Event names and payloads are declared once here.
 */
export interface ClientToServerEvents {
  ping: (payload: PingPayload, ack: (result: PongPayload) => void) => void;
  "room:join": (payload: RoomJoinPayload, ack: (result: RoomJoinResult) => void) => void;
}

export interface ServerToClientEvents {
  pong: (payload: PongPayload) => void;
  "readiness:updated": (payload: ReadinessUpdatedPayload) => void;
  "date:started": (payload: DateStartedPayload) => void;
  "room:presence": (payload: RoomPresenceUpdatedPayload) => void;
}

export interface InterServerEvents {
  // Reserved for server-to-server events (e.g. a future Redis pub/sub bus).
  [event: string]: never;
}

export interface SocketData {
  user?: { id: string };
}