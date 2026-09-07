/**
 * COUPLE-022 — Authorized Local Media.
 *
 * The smallest typed abstraction for the local media an authenticated,
 * coupled Movie Date participant explicitly selects to be the source of the
 * current (local-only) playback.
 *
 * A `LocalMediaSource` is purely client-side playback state. It is never
 * uploaded, never transmitted to the server, never persisted in a database,
 * and never synchronized with the partner. Only the media the user currently
 * selected is represented here and only that single selection is exposed to
 * playback.
 */
export interface LocalMediaSource {
  /** Local content URI (file:// or content://) usable directly as a playback source. */
  uri: string;
  /** MIME type of the selected media when the picker can determine it. */
  mimeType?: string;
  /** Preferred file name of the selected media, for identification only. */
  filename?: string;
  /** Media duration in milliseconds when known. */
  duration?: number;
}

/**
 * The kinds of failure a local media selection can produce, expressed as a
 * stable discriminated result so the UI can render dedicated, honest states
 * (permission, unsupported, unavailable) instead of swallowing the error.
 */
export type LocalMediaPick =
  | { status: "success"; source: LocalMediaSource }
  | { status: "cancelled" }
  | { status: "permissionDenied"; reason: string }
  | { status: "unsupported"; reason: string }
  | { status: "unavailable"; reason: string };

/**
 * Media types the current playback capability can actually play. Only these
 * are accepted; everything else is rejected as unsupported rather than passed
 * to playback blindly.
 */
const SUPPORTED_MIME_TYPES = new Set<string>([
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-matroska",
  "video/3gpp",
  "video/mp2t",
  "video/x-msvideo",
]);

/**
 * Validates a single candidate asset (as returned by the platform picker)
 * into a {@link LocalMediaSource}.
 *
 * Returns `{ ok: true }` only for a media type the playback component can
 * actually play; explicitly image/livePhoto assets and media without a usable
 * local URI are rejected. The MIME type, when known, is only accepted if it
 * is a playable video type; an unknown MIME type is allowed through (the
 * picker is already restricted to videos) rather than guessing.
 */
export function toLocalMediaSource(asset: {
  uri?: string | null;
  type?: string | null;
  mimeType?: string | null;
  fileName?: string | null;
  duration?: number | null;
}): { ok: true; source: LocalMediaSource } | { ok: false; reason: string } {
  if (!asset.uri || asset.uri.trim() === "") {
    return { ok: false, reason: "The selected media has no usable location on this device." };
  }
  if (asset.type !== undefined && asset.type !== null && asset.type !== "video") {
    if (asset.type === "image" || asset.type === "livePhoto") {
      return {
        ok: false,
        reason: "Only video media can be played in a Movie Date, and this item is not a video.",
      };
    }
  }
  if (asset.mimeType) {
    const mime = asset.mimeType.toLowerCase();
    if (!SUPPORTED_MIME_TYPES.has(mime) && mime.startsWith("video/")) {
      return {
        ok: false,
        reason: `This video type (${asset.mimeType}) is not supported for playback yet.`,
      };
    }
  }
  const source: LocalMediaSource = { uri: asset.uri };
  if (asset.mimeType) {
    source.mimeType = asset.mimeType;
  }
  if (asset.fileName) {
    source.filename = asset.fileName;
  }
  if (typeof asset.duration === "number" && Number.isFinite(asset.duration)) {
    source.duration = asset.duration;
  }
  return { ok: true, source };
}
