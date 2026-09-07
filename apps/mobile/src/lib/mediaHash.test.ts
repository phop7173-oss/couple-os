import { describe, expect, it } from "vitest";
import { IncrementalSha256, sha256Hex } from "./mediaHash";

/**
 * Deterministic byte generator (LCG) so the streaming tests are reproducible
 * and dependency-free — no node `crypto` in the mobile package. Reference
 * digests below were precomputed with a standard SHA-256 and embedded.
 */
function lcgBytes(seed: number, length: number): Uint8Array {
  let s = seed >>> 0;
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    s = (1103515245 * s + 12345) >>> 0;
    out[i] = (s >>> 16) & 0xff;
  }
  return out;
}

/** Reference SHA-256 (verified externally) for embedded vectors. */
const SHA4096 = "21a7bdfc9f79d1d5ab74a9033455d51dc9b69b4c117f88c51d6de282433aa02c";
const SHA1M = "469dc5dadd6f13912d70e44c9d716c008532d7b425dcf7537089b82a9dad7a81";

describe("IncrementalSha256 (COUPLE-023B)", () => {
  it("matches the known empty-input vector", () => {
    expect(sha256Hex(new Uint8Array(0))).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });

  it("matches classic SHA-256 vectors", () => {
    const cases: Array<[string, string]> = [
      ["abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"],
      ["The quick brown fox jumps over the lazy dog", "d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592"],
    ];
    for (const [input, expected] of cases) {
      const hasher = new IncrementalSha256();
      hasher.update(new TextEncoder().encode(input));
      expect(hasher.finalizeHex()).toBe(expected);
      expect(hasher.finalizeHex()).toBe(expected);
    }
  });

  it("one-shot hash matches the embedded vector for a 4096-byte stream", () => {
    expect(sha256Hex(lcgBytes(1, 4096))).toBe(SHA4096);
  });

  it("streams byte-by-byte and still matches the vector", () => {
    const payload = lcgBytes(1, 1000);
    const hasher = new IncrementalSha256();
    for (const byte of payload) {
      hasher.update(new Uint8Array([byte]));
    }
    expect(hasher.finalizeHex()).toBe(sha256Hex(payload));
  });

  it("streams in fixed chunk sizes and matches the 1 MiB vector", () => {
    const payload = lcgBytes(1, 1_000_000);
    for (const chunkSize of [1, 63, 64, 65, 127, 255, 256, 257, 1000, 4096, 65536]) {
      const hasher = new IncrementalSha256();
      for (let i = 0; i < payload.length; i += chunkSize) {
        hasher.update(payload.slice(i, i + chunkSize));
      }
      expect(hasher.finalizeHex(), `chunk ${chunkSize}`).toBe(SHA1M);
    }
  });

  it("matches when fed via base64 (DataChannel chunk form)", () => {
    const payload = lcgBytes(1, 4096);
    const hasher = new IncrementalSha256();
    hasher.updateBase64(bytesToBase64(payload));
    expect(hasher.finalizeHex()).toBe(SHA4096);
  });

  it("rejects updates after finalize", () => {
    const hasher = new IncrementalSha256();
    hasher.finalizeHex();
    expect(() => hasher.update(new Uint8Array([1]))).toThrow();
  });
});

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}