import { z } from "zod";
import { idSchema } from "@couple-os/shared";

/**
 * House WebView bridge contract (Integration Milestone 1).
 *
 * The 3D house runs in a WebView inside the Expo app. This is the ONLY
 * channel between the house page and React Native. Design rules, per
 * Himura 2026-12-24 (app + design are NOT finished; keep improving):
 *
 * - Versioned envelope (`v: 1`). A future v2 can be added beside v1;
 *   unknown versions/types are rejected, never guessed.
 * - Extensible: `actionIntent.action` is an open string (rooms, objects,
 *   wardrobe, Movie Date, chat actions can be added without a contract
 *   break), with a bounded JSON params record. New first-class message
 *   types are added as new union members.
 * - No secrets ever cross this bridge: no tokens, no session data. Only
 *   display identity (user id, character id) and presence state.
 * - Character ids are open strings, not a closed enum, so future
 *   characters/outfits do not break the contract. "astrea"/"hito" are
 *   the current two.
 */

export const HOUSE_BRIDGE_VERSION = 1 as const;

/** Current character ids; open string for future characters. */
export const houseCharacterIdSchema = z.string().min(1).max(64);
export type HouseCharacterId = z.infer<typeof houseCharacterIdSchema>;

/**
 * Feature flags/config handed to the house at startup. Every flag is
 * optional with a safe default so new features can be added without
 * breaking older house bundles, and vice versa.
 */
export const houseFeatureFlagsSchema = z.looseObject({
  /** Living-room Movie Date opens the real synced room (Milestone 4). */
  movieDateBridge: z.boolean().default(false),
    /** Real chat surfaces inside the house (Milestone 5). */
  chat: z.boolean().default(false),
    /** Wardrobe/outfit changing (future). */
  wardrobe: z.boolean().default(false),
    /** Background music; off until MP3 assets ship in the repo. */
  backgroundMusic: z.boolean().default(false),
  /** Realtime character sync (Integration Milestone 2). */
  realtimeSync: z.boolean().default(false),
});
export type HouseFeatureFlags = z.infer<typeof houseFeatureFlagsSchema>;

/** House -> app: the page booted and its bridge listener is installed. */
export const houseReadyMessageSchema = z.object({
  v: z.literal(HOUSE_BRIDGE_VERSION),
  type: z.literal("ready"),
  payload: z.object({
    /** House bundle version string, for diagnostics/compatibility. */
    bundleVersion: z.string().min(1).max(64),
  }),
});
export type HouseReadyMessage = z.infer<typeof houseReadyMessageSchema>;

/**
 * House -> app: the user intends an action in the house (tap object,
 * reaction, invite, ...). Milestone 1 only logs these; Milestone 2+
 * turns them into validated realtime couple events. `action` is an open
 * namespaced string, e.g. "object.sit", "partner.hug", "movie.invite",
 * "wardrobe.change" — new features add new actions, no contract break.
 */
export const houseActionIntentMessageSchema = z.object({
  v: z.literal(HOUSE_BRIDGE_VERSION),
  type: z.literal("actionIntent"),
  payload: z.object({
    action: z.string().min(1).max(128),
    /** Optional room/object/character the action targets. */
    targetId: z.string().min(1).max(128).optional(),
    /** Bounded free-form params for future actions. */
    params: z.record(z.string(), z.unknown()).optional(),
  }),
});
export type HouseActionIntentMessage = z.infer<
  typeof houseActionIntentMessageSchema
>;

/** Every message the house page may send to the app. */
/**
 * House -> app: hero live state (mode/room/position/action), throttled
 * by the injected bridge (~4Hz, on change). App forwards it as the
 * ephemeral `house:state` realtime event; never persisted.
 */
export const houseHeroStateMessageSchema = z.object({
  v: z.literal(HOUSE_BRIDGE_VERSION),
  type: z.literal("heroState"),
  payload: z.object({
    mode: z.enum(["happy", "sulk", "sad"]),
    roomId: z.string().min(1).max(64),
    position: z.object({
      x: z.number().min(-50).max(50),
      z: z.number().min(-50).max(50),
      yaw: z.number().min(-7).max(7).optional(),
    }),
    action: z.string().min(1).max(128),
    characterId: houseCharacterIdSchema.nullable().optional(),
  }),
});
export type HouseHeroStateMessage = z.infer<typeof houseHeroStateMessageSchema>;

export const houseToAppMessageSchema = z.discriminatedUnion("type", [
  houseReadyMessageSchema,
  houseActionIntentMessageSchema,
  houseHeroStateMessageSchema,
]);
export type HouseToAppMessage = z.infer<typeof houseToAppMessageSchema>;

/**
 * App -> house: who the hero is. Identity comes from the real account /
 * couple state; the prototype identity switch is disabled in the app
 * build. `characterId` is null until character assignment exists in the
 * backend — the house then uses its configured default character and the
 * app must not pretend the assignment is real yet.
 */
export const houseHeroIdentityMessageSchema = z.object({
  v: z.literal(HOUSE_BRIDGE_VERSION),
  type: z.literal("heroIdentity"),
  payload: z.object({
    userId: idSchema,
    coupleId: idSchema,
    characterId: houseCharacterIdSchema.nullable(),
    features: houseFeatureFlagsSchema,
  }),
});
export type HouseHeroIdentityMessage = z.infer<
  typeof houseHeroIdentityMessageSchema
>;

/**
 * App -> house: real partner presence from the couple realtime socket.
 * `unknown` is the honest state before the socket reports; the house
 * must never simulate partner presence in the app build.
 */
export const housePartnerPresenceMessageSchema = z.object({
  v: z.literal(HOUSE_BRIDGE_VERSION),
  type: z.literal("partnerPresence"),
  payload: z.object({
    partnerUserId: idSchema,
    state: z.enum(["online", "offline", "unknown"]),
    lastSeenAt: z.string().datetime().nullable(),
  }),
});
export type HousePartnerPresenceMessage = z.infer<
  typeof housePartnerPresenceMessageSchema
>;

/** Every message the app may send to the house page. */
/**
 * App -> house: real partner character state from the realtime socket
 * (Milestone 2). `stale: true` = last-known while partner offline;
 * the house labels it and never simulates movement for it.
 */
export const housePartnerStateMessageSchema = z.object({
  v: z.literal(HOUSE_BRIDGE_VERSION),
  type: z.literal("partnerState"),
  payload: z.object({
    partnerUserId: idSchema,
    mode: z.enum(["happy", "sulk", "sad"]),
    roomId: z.string().min(1).max(64),
    position: z.object({
      x: z.number().min(-50).max(50),
      z: z.number().min(-50).max(50),
      yaw: z.number().min(-7).max(7).optional(),
    }),
    action: z.string().min(1).max(128),
    stale: z.boolean(),
    updatedAt: z.string().datetime(),
  }),
});
export type HousePartnerStateMessage = z.infer<
  typeof housePartnerStateMessageSchema
>;

/** App -> house: a validated partner action/reaction/invite event. */
export const housePartnerActionMessageSchema = z.object({
  v: z.literal(HOUSE_BRIDGE_VERSION),
  type: z.literal("partnerAction"),
  payload: z.object({
    action: z.string().min(1).max(128),
    actorUserId: idSchema,
    params: z.record(z.string(), z.unknown()).optional(),
  }),
});
export type HousePartnerActionMessage = z.infer<
  typeof housePartnerActionMessageSchema
>;

export const appToHouseMessageSchema = z.discriminatedUnion("type", [
  houseHeroIdentityMessageSchema,
  housePartnerPresenceMessageSchema,
  housePartnerStateMessageSchema,
  housePartnerActionMessageSchema,
]);
export type AppToHouseMessage = z.infer<typeof appToHouseMessageSchema>;

/** Hard cap so a broken/hostile page cannot flood the bridge. */
export const HOUSE_BRIDGE_MAX_MESSAGE_BYTES = 16_384;

/**
 * Parses and validates one raw bridge message from the house page.
 * Returns null for anything invalid (bad JSON, wrong version, unknown
 * type, oversized) — callers drop nulls silently and never act on them.
 */
export function parseHouseToAppMessage(raw: string): HouseToAppMessage | null {
  if (raw.length > HOUSE_BRIDGE_MAX_MESSAGE_BYTES) {
    return null;
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = houseToAppMessageSchema.safeParse(json);
  return parsed.success ? parsed.data : null;
}
