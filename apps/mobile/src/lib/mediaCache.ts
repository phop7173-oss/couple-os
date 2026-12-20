/**
 * COUPLE-023B — file-backed temp cache for a transferred movie.
 *
 * The receiver streams DataChannel chunks into a temp file (NEVER holding the
 * movie in RAM), then verifies size + SHA-256 against the creator's declared
 * values, and only then atomically promotes the temp cache to a usable local
 * media file (`LocalMediaSource`).
 *
 * Privacy/safety: the cache lives in the app's private cache/document
 * directory only. It never uploads bytes; it never exposes a path. The final
 * promoted file is returned as a `LocalMediaSource` so the existing
 * playback/readiness layer can use it exactly like a user-selected local copy.
 *
 * The filesystem is behind a tiny {@link MediaFileAdapter} boundary so the
 * orchestration logic runs unchanged in the node probe suite (in-memory
 * adapter) and on device (expo-file-system adapter). The heavy lifting —
 * append ordering, size guard, incremental hash, atomic promote — lives here
 * and is fully unit-tested.
 */
import { IncrementalSha256 } from "./mediaHash";
import type { LocalMediaSource } from "./localMedia";

/** Bytes a single chunk may hold to keep midway memory bounded. */
export const MEDIA_CACHE_APPEND_CHUNK_LIMIT = 4 * 1024 * 1024;

/** Outcome states for the receiver-side cache. */
export type MediaCacheResult =
  | { status: "ok" }
  | { status: "sizeMismatch"; expected: number; actual: number }
  | { status: "hashMismatch" }
  | { status: "corrupt"; reason: string };

/**
 * Minimal bytes-in/bytes-out file boundary the cache needs. On device this is
 * backed by `expo-file-system`; in node tests it is an in-memory map.
 */
export interface MediaFileAdapter {
  /** Whether a file already exists at the given key. */
  exists(key: string): Promise<boolean>;
  /** Opens a fresh empty file (fail if it already exists). */
  create(key: string): Promise<void>;
  /** Appends raw bytes at the end of the file. */
  append(key: string, bytes: Uint8Array): Promise<void>;
  /** Returns the current length of the file in bytes. */
  size(key: string): Promise<number>;
  /** Streams the file's bytes in chunks to the callback (read-only). */
  read(key: string, onChunk: (chunk: Uint8Array) => Promise<void> | void): Promise<void>;
  /** Atomically moves the file at `fromKey` to `toKey` (overwrite target). */
  move(fromKey: string, toKey: string): Promise<void>;
  /** Removes a file if it exists (idempotent cleanup). */
  delete(key: string): Promise<void>;
}

/**
 * Receiver cache lifecycle for one transfer. Owns a temp key for the
 * duration of a transfer and a promoted target key for the final usable file.
 *
 * `expectedSize` is the creator's REAL client-side file size (from the
 * `transfer:accepted` metadata that resolves `MediaSource.size = 0`).
 */
export class MediaCache {
  constructor(
    private readonly fs: MediaFileAdapter,
    private readonly options: {
      tempKey: string;
      finalKey: string;
      finalUri: string;
      filename: string;
      mimeType: string;
      expectedSize: number;
      expectedHash: string;
      onProgress?: (receivedBytes: number) => void;
    },
  ) {}

  /**
   * Creates the fresh temp file. Returns `{ status: "ok" }`, or
   * `{ status: "alreadyExists" }` if a partial file is present (caller decides
   * whether to resume or clear it).
   */
  async prepare(): Promise<{ status: "ok" } | { status: "alreadyExists" }> {
    if (await this.fs.exists(this.options.tempKey)) {
      return { status: "alreadyExists" };
    }
    await this.fs.create(this.options.tempKey);
    return { status: "ok" };
  }

  /** Returns the temp file's current byte length (0 before any append). */
  async byteLength(): Promise<number> {
    if (!(await this.fs.exists(this.options.tempKey))) {
      return 0;
    }
    return this.fs.size(this.options.tempKey);
  }

  /**
   * Appends a chunk's raw bytes in strict sequence. The caller is responsible
   * for ordering (the transfer state machine guarantees it); this only guards
   * the total length and emits progress.
   */
  async appendChunk(bytes: Uint8Array): Promise<{ status: "ok" } | { status: "sizeMismatch"; expected: number; actual: number }> {
    // Reject a single oversized chunk outright rather than silently dropping
    // bytes. A silent skip would corrupt the temp file and only later surface
    // as an opaque hash/size failure, hiding an out-of-protocol peer. The
    // orderly 256KiB sender never triggers this; it is a resource/abuse bound
    // against an untrusted peer. The receiver treats this as a failed transfer.
    if (bytes.byteLength > MEDIA_CACHE_APPEND_CHUNK_LIMIT) {
      return { status: "sizeMismatch", expected: MEDIA_CACHE_APPEND_CHUNK_LIMIT, actual: bytes.byteLength };
    }
    const current = await this.byteLength();
    const next = current + bytes.byteLength;
    if (next > this.options.expectedSize) {
      return { status: "sizeMismatch", expected: this.options.expectedSize, actual: next };
    }
    await this.fs.append(this.options.tempKey, bytes);
    this.options.onProgress?.(next);
    return { status: "ok" };
  }

  /**
   * Verifies the accumulated temp file (size and, when an
   * `expectedHash` is configured, the whole-file SHA-256) against the declared
   * values. If valid, atomically promotes it to the final key and returns a
   * usable {@link LocalMediaSource}.
   *
   * An empty `expectedHash` skips the hash comparison: the transfer receiver
   * (`MediaReceiver.finish`) is then the authoritative whole-file hash guard
   * (it captured the peer's "hash" message mid-stream), and this cache only
   * re-checks size + promotes.
   */
  async verifyAndPromote(): Promise<MediaCacheResult | { status: "ok"; source: LocalMediaSource }> {
    const actual = await this.byteLength();
    if (actual !== this.options.expectedSize) {
      return { status: "sizeMismatch", expected: this.options.expectedSize, actual };
    }
    if (this.options.expectedHash !== "") {
      const hasher = new IncrementalSha256();
      await this.fs.read(this.options.tempKey, (chunk) => {
        hasher.update(chunk);
      });
      const digest = hasher.finalizeHex();
      if (digest !== this.options.expectedHash.toLowerCase()) {
        return { status: "hashMismatch" };
      }
    }
    await this.fs.move(this.options.tempKey, this.options.finalKey);
    return {
      status: "ok",
      source: {
        uri: this.options.finalUri,
        mimeType: this.options.mimeType,
        filename: this.options.filename,
      },
    };
  }

  /** Best-effort removal of any partial temp/final file. */
  async discard(): Promise<void> {
    if (await this.fs.exists(this.options.tempKey)) {
      await this.fs.delete(this.options.tempKey);
    }
  }
}