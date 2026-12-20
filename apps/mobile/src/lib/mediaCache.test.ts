import { describe, expect, it } from "vitest";
import { sha256Hex } from "./mediaHash";
import { MediaCache, MEDIA_CACHE_APPEND_CHUNK_LIMIT } from "./mediaCache";
import type { MediaFileAdapter } from "./mediaCache";

/** Deterministic LCG bytes — no node crypto in the mobile package. */
function lcg(seed: number, length: number): Uint8Array {
  let s = seed >>> 0;
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    s = (1103515245 * s + 12345) >>> 0;
    out[i] = (s >>> 16) & 0xff;
  }
  return out;
}

/** In-memory adapter: a single keyed byte buffer per path. */
function makeMemoryFs(): {
  fs: MediaFileAdapter;
  files: Map<string, Uint8Array>;
} {
  const files = new Map<string, Uint8Array>();
  const fs: MediaFileAdapter = {
    exists: async (key) => files.has(key),
    create: async (key) => {
      if (files.has(key)) throw new Error("file exists");
      files.set(key, new Uint8Array(0));
    },
    append: async (key, bytes) => {
      const existing = files.get(key) ?? new Uint8Array(0);
      const merged = new Uint8Array(existing.length + bytes.length);
      merged.set(existing, 0);
      merged.set(bytes, existing.length);
      files.set(key, merged);
    },
    size: async (key) => {
      const existing = files.get(key);
      return existing === undefined ? 0 : existing.length;
    },
    read: async (key, onChunk) => {
      const bytes = files.get(key);
      if (bytes === undefined) throw new Error("missing file");
      const chunkSize = 1024;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        await onChunk(bytes.slice(i, i + chunkSize));
      }
    },
    move: async (fromKey, toKey) => {
      const bytes = files.get(fromKey);
      if (bytes === undefined) throw new Error("missing file");
      files.set(toKey, bytes);
      files.delete(fromKey);
    },
    delete: async (key) => {
      files.delete(key);
    },
  };
  return { fs, files };
}

function makeCache(fs: MediaFileAdapter, payload: Uint8Array, overrides: Record<string, unknown> = {}) {
  return new MediaCache(fs, {
    tempKey: "tmp/movie",
    finalKey: "final/movie.mp4",
    finalUri: "file:///final/movie.mp4",
    filename: "movie.mp4",
    mimeType: "video/mp4",
    expectedSize: payload.length,
    expectedHash: sha256Hex(payload),
    ...overrides,
  });
}

describe("MediaCache (COUPLE-023B)", () => {
  it("prepares a fresh temp file only once", async () => {
    const { fs, files } = makeMemoryFs();
    const cache = makeCache(fs, new Uint8Array(0));
    expect((await cache.prepare()).status).toBe("ok");
    expect(files.has("tmp/movie")).toBe(true);
    expect((await cache.prepare()).status).toBe("alreadyExists");
  });

  it("appends chunks in sequence and reaches the expected size", async () => {
    const { fs } = makeMemoryFs();
    const payload = lcg(1, 2000);
    const cache = makeCache(fs, payload);
    await cache.prepare();
    for (let i = 0; i < payload.length; i += 100) {
      await cache.appendChunk(payload.slice(i, i + 100));
    }
    expect(await cache.byteLength()).toBe(payload.length);
  });

  it("rejects a single oversized chunk outright (untrusted-peer bound)", async () => {
    const { fs } = makeMemoryFs();
    const payload = lcg(1, 100);
    const cache = makeCache(fs, payload);
    await cache.prepare();
    const oversized = new Uint8Array(MEDIA_CACHE_APPEND_CHUNK_LIMIT + 1);
    const result = await cache.appendChunk(oversized);
    expect(result.status).toBe("sizeMismatch");
    expect(await fs.exists("tmp/movie")).toBe(true);
    expect(await cache.byteLength()).toBe(0);
  });

  it("rejects a chunk that would exceed the expected size", async () => {
    const { fs } = makeMemoryFs();
    const payload = lcg(1, 200);
    const cache = makeCache(fs, payload);
    await cache.prepare();
    const result = await cache.appendChunk(lcg(2, 300));
    expect(result.status).toBe("sizeMismatch");
    expect((result as { expected: number }).expected).toBe(200);
  });

  it("reports a size mismatch on verify if too few bytes were received", async () => {
    const { fs } = makeMemoryFs();
    const payload = lcg(1, 1000);
    const cache = makeCache(fs, payload);
    await cache.prepare();
    await cache.appendChunk(payload.slice(0, 999));
    const result = await cache.verifyAndPromote();
    expect(result.status).toBe("sizeMismatch");
  });

  it("reports a hash mismatch when content differs from the expected digest", async () => {
    const { fs } = makeMemoryFs();
    const payload = lcg(1, 2000);
    const cache = makeCache(fs, payload, { expectedHash: sha256Hex(lcg(2, 2000)) });
    await cache.prepare();
    for (let i = 0; i < payload.length; i += 200) {
      await cache.appendChunk(payload.slice(i, i + 200));
    }
    const result = await cache.verifyAndPromote();
    expect(result.status).toBe("hashMismatch");
  });

  it("promotes a verified temp file to a usable LocalMediaSource (no temp leftover)", async () => {
    const { fs, files } = makeMemoryFs();
    const payload = lcg(1, 3000);
    const cache = makeCache(fs, payload);
    await cache.prepare();
    for (let i = 0; i < payload.length; i += 150) {
      await cache.appendChunk(payload.slice(i, i + 150));
    }
    const result = await cache.verifyAndPromote();
    expect(result.status).toBe("ok");
    const source = result as Extract<typeof result, { status: "ok" }>;
    const localSource = "source" in source ? (source as { source: { uri: string; mimeType: string; filename: string } }).source : null;
    expect(localSource?.uri).toBe("file:///final/movie.mp4");
    expect(localSource?.mimeType).toBe("video/mp4");
    expect(files.has("tmp/movie")).toBe(false);
    expect(files.has("final/movie.mp4")).toBe(true);
  });

  it("discard removes a partial temp file idempotently", async () => {
    const { fs, files } = makeMemoryFs();
    const payload = lcg(1, 1000);
    const cache = makeCache(fs, payload, { expectedSize: 2000 });
    await cache.prepare();
    await cache.appendChunk(lcg(2, 500));
    await cache.discard();
    expect(await fs.exists("tmp/movie")).toBe(false);
    await cache.discard();
    expect(files.size).toBe(0);
  });
});