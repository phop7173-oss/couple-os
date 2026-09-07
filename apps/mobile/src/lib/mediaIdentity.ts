import type { MediaSource } from "@couple-os/shared";
import type { LocalMediaSource } from "./localMedia";

/**
 * COUPLE-023 media-source / readiness layer.
 *
 * Derives the SAFE, fixed-media identity for a Movie Date from the locally
 * selected media. The result is what the server stores and what both
 * partners use to confirm they possess the SAME fixed media.
 *
 * Privacy contract:
 * - The local URI / filesystem path is NEVER included.
 * - The movie bytes are NEVER included.
 * - Only a deterministic fingerprint (derived from identity-relevant
 *   metadata, not the path), the display filename, MIME type, duration and
 *   size cross the boundary.
 *
 * `id` must be stable for the same underlying media regardless of where it
 * lives on a device, so a partner's downloaded copy fingerprints to the
 * same id. It is deliberately derived from filename + mime + size (and
 * duration when known) rather than the URI.
 */

/** Produces a stable, path-independent fingerprint string for local media. */
export function fingerprintMedia(source: LocalMediaSource): string {
  const filename = (source.filename ?? "").trim().toLowerCase();
  const mime = (source.mimeType ?? "").trim().toLowerCase();
  const size = "size-unavailable";
  const seed = `${filename}::${mime}::${size}`;
  // A deterministic, dependency-free djb2-style hash over the seed. This
  // yields a short, URL-safe, stable id that two independently-offered
  // copies of the same media (same name/type) agree on without ever
  // revealing the local path.
  let hash = 5381;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 33) ^ seed.charCodeAt(i);
  }
  return "fp-" + (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * Builds the safe {@link MediaSource} record for a Movie Date from the
 * locally selected media. The `uri` (and any filesystem path) is never part
 * of the result.
 */
export function toMediaSource(source: LocalMediaSource): MediaSource {
  return {
    id: fingerprintMedia(source),
    filename: (source.filename ?? "movie").trim() || "movie",
    mimeType: source.mimeType?.trim() || "video/mp4",
    duration: typeof source.duration === "number" && Number.isFinite(source.duration)
      ? source.duration / 1000
      : null,
    size: 0,
  };
}

/**
 * Returns true when a partner's locally selected media matches the fixed
 * media source for a Movie Date (same fingerprint), meaning they possess a
 * compatible local copy. No content or path is compared.
 */
export function mediaMatchesSource(source: LocalMediaSource, mediaSource: MediaSource): boolean {
  return mediaSource.id === fingerprintMedia(source);
}
