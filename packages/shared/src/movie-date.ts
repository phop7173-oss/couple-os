import { z } from "zod";
import { idSchema } from "./ids";
import { isoTimestampSchema } from "./time";

export const movieDateStatusSchema = z.enum(["PENDING", "READY", "STARTED", "COMPLETED"]);

export type MovieDateStatus = z.infer<typeof movieDateStatusSchema>;

/**
 * The persisted shape of a Movie Date as stored by the repository layer.
 * The server is the single source of truth; this record is never computed
 * client-side.
 */
export interface MovieDateRecord {
  id: string;
  name: string;
  partnerAId: string;
  partnerBId: string;
  /** Owning couple (Milestone 1). Null only for pre-M1 legacy rows. */
  coupleId: string | null;
  aReady: boolean;
  bReady: boolean;
  /**
   * The fixed media source, present once the creator has selected it. Null
   * before any media has been chosen. Only safe metadata (never bytes, a
   * local path, or a private URI) is stored.
   */
  mediaSource: MediaSource | null;
  status: MovieDateStatus;
  createdAt: string;
  updatedAt: string;
}

export const movieDatePartnerSchema = z.object({
  id: idSchema,
  ready: z.boolean(),
});

export type MovieDatePartner = z.infer<typeof movieDatePartnerSchema>;

/**
 * The FIXED media source for a Movie Date.
 *
 * ONE Movie Date = ONE fixed media source. The creator sets it once; it is
 * never changed later. Only SAFE metadata is stored/shared here — the media
 * identity/fingerprint, a display filename, MIME type, duration and size.
 *
 * It deliberately does NOT contain:
 * - the movie bytes (never uploaded or permanently stored server-side),
 * - a local filesystem path,
 * - a private local URI,
 * - any arbitrary device-specific media reference.
 *
 * `id` is a privacy-preserving fingerprint of the local media (e.g. derived
 * from filename + size) so a partner's local match can be verified as the
 * SAME fixed media without revealing any local path or URI.
 */
export const mediaSourceSchema = z.object({
  id: z.string().min(1).max(200),
  filename: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(120),
  duration: z.number().min(0).max(604_800).nullish(),
  size: z.number().min(0).max(1_099_511_627_776),
});

export type MediaSource = z.infer<typeof mediaSourceSchema>;

/**
 * The room's shared session presence: the ids of the partners currently
 * connected inside a Movie Date room (the server is the source of truth).
 * A partner is "present" only while their authenticated socket has joined
 * and remains connected to the room; the set is re-derived by the server on
 * every join and disconnect, so both clients always see the same state even
 * across a reconnect.
 */
export const roomPresenceSchema = z.object({
  movieDateId: idSchema,
  presentUserIds: z.array(idSchema),
});

export type RoomPresence = z.infer<typeof roomPresenceSchema>;

/**
 * The authoritative view of a Movie Date shared with both clients over HTTP
 * and realtime events.
 */
export const movieDateViewSchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(120),
  partnerA: movieDatePartnerSchema,
  partnerB: movieDatePartnerSchema,
  mediaSource: mediaSourceSchema.nullable().optional(),
  status: movieDateStatusSchema,
  canStart: z.boolean(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
});

export type MovieDateView = z.infer<typeof movieDateViewSchema>;

/** All Movie Dates of one couple, ordered by their creation time. */
export const movieDateListSchema = z.array(movieDateViewSchema);

export type MovieDateList = z.infer<typeof movieDateListSchema>;

/**
 * Whether a Movie Date has a fixed media source that can be started.
 * A Movie Date is not ready to watch until the creator has fixed the film —
 * one Movie Date = one media source.
 */
export function hasMediaSource(
  mediaSource: MediaSource | null | undefined,
): mediaSource is MediaSource {
  return mediaSource !== null && mediaSource !== undefined;
}

/**
 * Derives the shared status from the two readiness flags, whether a fixed
 * media source has been set, and the current status. The date only becomes
 * READY when BOTH partners are ready AND a fixed media source exists — a
 * Movie Date with no fixed film cannot be ready to watch.
 *
 * Once a date is STARTED or COMPLETED those states are terminal and are
 * never downgraded by readiness changes.
 */
export function deriveStatus(
  aReady: boolean,
  bReady: boolean,
  current: MovieDateStatus,
  mediaFixed: boolean,
): MovieDateStatus {
  if (current === "STARTED" || current === "COMPLETED") {
    return current;
  }
  return aReady && bReady && mediaFixed ? "READY" : "PENDING";
}

/**
 * Whether the movie may start. It requires BOTH partners ready, a FIXED
 * media source, and the date not already started/completed. UI gating and
 * server-side start enforcement both use this single rule, so a Movie Date
 * can never start without a fixed film and both ready.
 */
export function deriveCanStart(
  aReady: boolean,
  bReady: boolean,
  status: MovieDateStatus,
  mediaFixed: boolean,
): boolean {
  return (
    aReady &&
    bReady &&
    mediaFixed &&
    status !== "STARTED" &&
    status !== "COMPLETED"
  );
}

export function toMovieDateView(record: MovieDateRecord): MovieDateView {
  const mediaFixed = hasMediaSource(record.mediaSource);
  return {
    id: record.id,
    name: record.name,
    partnerA: { id: record.partnerAId, ready: record.aReady },
    partnerB: { id: record.partnerBId, ready: record.bReady },
    mediaSource: record.mediaSource,
    status: deriveStatus(record.aReady, record.bReady, record.status, mediaFixed),
    canStart: deriveCanStart(record.aReady, record.bReady, record.status, mediaFixed),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

/**
 * The shared playback state for a Movie Date room. The server holds the
 * authoritative copy in memory; clients receive it over realtime and apply
 * it to their local media player.
 *
 * `position` is the playback position in seconds at the moment `updatedAt`
 * was recorded. A client receiving this state can compute the current
 * position as `position + (now - updatedAt) / 1000` when `status` is
 * `"playing"`.
 *
 * `revision` is a monotonically increasing counter. Clients discard any
 * state whose revision is not strictly greater than the last one they
 * applied, which safely handles stale or reordered network events.
 */
export const playbackStateSchema = z.object({
  status: z.enum(["playing", "paused"]),
  position: z.number().min(0).max(604_800),
  revision: z.number().int().min(0).max(1_000_000_000),
  updatedAt: isoTimestampSchema,
});

export type PlaybackState = z.infer<typeof playbackStateSchema>;

/**
 * Creates the default (initial) playback state for a Movie Date room that
 * has not yet received any playback events.
 */
export function defaultPlaybackState(): PlaybackState {
  return {
    status: "paused",
    position: 0,
    revision: 0,
    updatedAt: new Date(0).toISOString(),
  };
}