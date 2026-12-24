import { z } from "zod";
import { idSchema, isoTimestampSchema } from "@couple-os/shared";

/**
 * House realtime character sync (Integration Milestone 2).
 *
 * Exactly two partners share one house. The server resolves the couple
 * from authenticated membership (never a client-supplied couple id),
 * derives sender identity itself, and broadcasts only inside that
 * couple's room — a third user receives nothing.
 *
 * Persistence decision: mode changes, partner-directed actions and
 * invites are durable couple events (append-only log, replayed on
 * reconnect); position/room/current-action are ephemeral live state
 * (throttled, last-known snapshot on join, labelled stale when the
 * partner is offline). Persisting 4Hz positions would bloat the log
 * with data that is meaningless minutes later.
 *
 * Extensibility (app/design NOT finished): action names are open
 * namespaced strings validated against a registry of known kinds;
 * unknown future actions are rejected today but adding one is a
 * registry entry, not a wire break. Rooms/characters are open strings.
 */

export const HOUSE_REALTIME_VERSION = 1 as const;

export const houseModeSchema = z.enum(["happy", "sulk", "sad"]);
export type HouseMode = z.infer<typeof houseModeSchema>;

/** Open room id (living/kitchen/... today, future rooms need no break). */
export const houseRoomIdSchema = z.string().min(1).max(64);

/** Bounded house coordinates (prototype house is ~20x14 units). */
export const housePositionSchema = z.object({
  x: z.number().min(-50).max(50),
  z: z.number().min(-50).max(50),
  /** Facing yaw in radians. */
  yaw: z.number().min(-Math.PI * 2).max(Math.PI * 2).optional(),
});
export type HousePosition = z.infer<typeof housePositionSchema>;

/**
 * Ephemeral live character state, client -> server -> partner.
 * Throttled client-side (~4Hz, only on change) and rate-limited
 * server-side. `action` is an open namespaced string
 * (idle/walk/sit/cook/react.wave/object.sit/...).
 */
export const houseStateUpdateSchema = z.object({
  v: z.literal(HOUSE_REALTIME_VERSION),
  mode: houseModeSchema,
  roomId: houseRoomIdSchema,
  position: housePositionSchema,
  action: z.string().min(1).max(128),
  characterId: z.string().min(1).max(64).nullable().optional(),
});
export type HouseStateUpdate = z.infer<typeof houseStateUpdateSchema>;

/** Server -> partner: state with server-derived sender + timestamp. */
export const houseStateBroadcastSchema = houseStateUpdateSchema.extend({
  userId: idSchema,
  updatedAt: isoTimestampSchema,
});
export type HouseStateBroadcast = z.infer<typeof houseStateBroadcastSchema>;

/**
 * Partner-directed + reaction actions. Registry-driven gating:
 * - `affection` (hug/kiss): receiver must be happy, or sulk accepts
 *   comfort-style approach only via `comfort`; sad accepts hug/comfort,
 *   not kiss. This mirrors prototype receiver-mode gating, enforced
 *   again server-side so a modified client cannot force affection.
 * - `comfort`: allowed in every mode (it is the sulk/sad remedy).
 * - `gift`/`follow`: allowed unless receiver is sulk (needs space).
 * - `reaction.*`: self expression, always allowed.
 * - `invite.*`: shared-activity invites, receiver accepts/ignores.
 */
export const HOUSE_ACTION_REGISTRY = {
  "partner.hug": { kind: "affection", modes: ["happy", "sad"] },
  "partner.kiss": { kind: "affection", modes: ["happy"] },
  "partner.comfort": { kind: "comfort", modes: ["happy", "sulk", "sad"] },
  "partner.gift": { kind: "social", modes: ["happy", "sad"] },
  "partner.follow": { kind: "social", modes: ["happy", "sad"] },
} as const satisfies Record<
  string,
  { kind: string; modes: readonly HouseMode[] }
>;

export type HousePartnerAction = keyof typeof HOUSE_ACTION_REGISTRY;

export function isHousePartnerAction(
  action: string,
): action is HousePartnerAction {
  return action in HOUSE_ACTION_REGISTRY;
}

/** Pure receiver-mode gate, shared by server (enforce) and tests/UI. */
export function canReceiveHouseAction(
  action: string,
  receiverMode: HouseMode,
): boolean {
  if (action.startsWith("reaction.")) return true;
  if (action.startsWith("invite.")) return true;
  if (!isHousePartnerAction(action)) return false;
  const modes: readonly HouseMode[] = HOUSE_ACTION_REGISTRY[action].modes;
  return modes.includes(receiverMode);
}

export const houseActionRequestSchema = z.object({
  v: z.literal(HOUSE_REALTIME_VERSION),
  /** Open namespaced action; server registry decides acceptance. */
  action: z.string().min(1).max(128),
  /** Bounded params (reaction id, invite kind, ...). */
  params: z.record(z.string(), z.unknown()).optional(),
  clientEventId: idSchema,
});
export type HouseActionRequest = z.infer<typeof houseActionRequestSchema>;

export const houseActionBroadcastSchema = z.object({
  v: z.literal(HOUSE_REALTIME_VERSION),
  action: z.string().min(1).max(128),
  params: z.record(z.string(), z.unknown()).optional(),
  actorUserId: idSchema,
  clientEventId: idSchema,
  createdAt: isoTimestampSchema,
});
export type HouseActionBroadcast = z.infer<typeof houseActionBroadcastSchema>;

export const houseActionResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("sent"), event: houseActionBroadcastSchema }),
  z.object({
    status: z.literal("rejected"),
    reason: z.enum([
      "unauthorized",
      "invalid_action",
      "receiver_mode",
      "partner_offline",
      "rate_limited",
      "server_error",
    ]),
    /** Receiver mode at rejection, so UI can explain honestly. */
    receiverMode: houseModeSchema.optional(),
  }),
]);
export type HouseActionResult = z.infer<typeof houseActionResultSchema>;

/**
 * Shared-action invite lifecycle: invite -> accept | ignore.
 * Invites are durable couple events; the pending set is rebuilt from
 * the log/snapshot so a reconnecting partner still sees the choice.
 */
export const houseInviteRequestSchema = z.object({
  v: z.literal(HOUSE_REALTIME_VERSION),
  /** Open invite kind: movie/cooking/sleep/... (future kinds ok). */
  kind: z.string().min(1).max(64),
  clientEventId: idSchema,
});
export type HouseInviteRequest = z.infer<typeof houseInviteRequestSchema>;

export const houseInviteResponseSchema = z.object({
  v: z.literal(HOUSE_REALTIME_VERSION),
  inviteId: idSchema,
  response: z.enum(["accept", "ignore"]),
  clientEventId: idSchema,
});
export type HouseInviteResponse = z.infer<typeof houseInviteResponseSchema>;

export const houseInviteBroadcastSchema = z.object({
  v: z.literal(HOUSE_REALTIME_VERSION),
  inviteId: idSchema,
  kind: z.string().min(1).max(64),
  fromUserId: idSchema,
  /** Present on response broadcasts. */
  response: z.enum(["accept", "ignore"]).optional(),
  responderUserId: idSchema.optional(),
  createdAt: isoTimestampSchema,
});
export type HouseInviteBroadcast = z.infer<typeof houseInviteBroadcastSchema>;

/** Snapshot on house:join / reconnect resync. Last-known, labelled. */
export const houseSnapshotSchema = z.object({
  v: z.literal(HOUSE_REALTIME_VERSION),
  coupleId: idSchema,
  /** Latest known state per partner user id (may be stale/offline). */
  states: z.array(houseStateBroadcastSchema).max(2),
  pendingInvites: z.array(houseInviteBroadcastSchema).max(16),
  serverTime: isoTimestampSchema,
});
export type HouseSnapshot = z.infer<typeof houseSnapshotSchema>;

export const houseJoinResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("joined"), snapshot: houseSnapshotSchema }),
  z.object({
    status: z.literal("rejected"),
    reason: z.enum(["no_active_couple", "rate_limited", "server_error"]),
  }),
]);
export type HouseJoinResult = z.infer<typeof houseJoinResultSchema>;
