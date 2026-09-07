/**
 * COUPLE-023B — incremental SHA-256 over a streamed media file.
 *
 * WebRTC transfers a movie in bounded chunks; the receiver must compute a
 * single SHA-256 of the WHOLE file incrementally (without holding the file in
 * RAM) so the final digest can be compared against the creator's digest before
 * the temp cache is promoted to usable local media (COUPLE-023B hash-guard).
 *
 * This is a stand-alone, dependency-free streaming SHA-256 (FIPS 180-4)
 * written in pure TypeScript. Reasons it is NOT delegated to a native sha
 * module:
 *  - `expo-crypto` is one-shot over a whole buffer; it cannot incrementally
 *    digest a file streamed in 256 KiB chunks without buffering the entire file.
 *  - Keeping the digest pure means the exact same code runs in the node probe
 *    suite (no native stub), on iOS and on Android, so verification is
 *    byte-for-byte portable.
 * It is verified in tests against Node's `crypto` over known vectors and
 * random streams.
 */

// SHA-256 round constants (first 32 bits of the fractional parts of the cube
// roots of the first 64 primes).
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function ch(x: number, y: number, z: number): number {
  return (x & y) ^ (~x & z);
}

function maj(x: number, y: number, z: number): number {
  return (x & y) ^ (x & z) ^ (y & z);
}

const INITIAL_STATE = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]);

const BLOCK_BYTES = 64;

/**
 * Streaming SHA-256 accumulator (FIPS 180-4). Feed chunks via `update`, then
 * read the fixed 64-char hex digest via `finalizeHex()` once all bytes are
 * absorbed.
 */
export class IncrementalSha256 {
  private state = new Uint32Array(INITIAL_STATE);
  private buffer = new Uint8Array(BLOCK_BYTES);
  private bufferLen = 0;
  private totalBytes = 0;
  private finalized = false;

  private processBlock(block: Uint8Array): void {
    const w = new Uint32Array(64);
    for (let i = 0; i < 16; i++) {
      const j = i * 4;
      w[i] = (block[j] << 24) | (block[j + 1] << 16) | (block[j + 2] << 8) | block[j + 3];
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = this.state[0];
    let b = this.state[1];
    let c = this.state[2];
    let d = this.state[3];
    let e = this.state[4];
    let f = this.state[5];
    let g = this.state[6];
    let h = this.state[7];
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const t1 = (h + S1 + ch(e, f, g) + K[i] + w[i]) >>> 0;
      const t2 = (S0 + maj(a, b, c)) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    this.state[0] = (this.state[0] + a) >>> 0;
    this.state[1] = (this.state[1] + b) >>> 0;
    this.state[2] = (this.state[2] + c) >>> 0;
    this.state[3] = (this.state[3] + d) >>> 0;
    this.state[4] = (this.state[4] + e) >>> 0;
    this.state[5] = (this.state[5] + f) >>> 0;
    this.state[6] = (this.state[6] + g) >>> 0;
    this.state[7] = (this.state[7] + h) >>> 0;
  }

  /** Absorbs one chunk of bytes into the running digest. */
  update(chunk: Uint8Array): void {
    if (this.finalized) {
      throw new Error("IncrementalSha256: cannot update after finalize()");
    }
    this.totalBytes += chunk.byteLength;
    let offset = 0;
    while (offset < chunk.byteLength) {
      const free = BLOCK_BYTES - this.bufferLen;
      const take = Math.min(free, chunk.byteLength - offset);
      this.buffer.set(chunk.subarray(offset, offset + take), this.bufferLen);
      this.bufferLen += take;
      offset += take;
      if (this.bufferLen === BLOCK_BYTES) {
        this.processBlock(this.buffer);
        this.bufferLen = 0;
      }
    }
  }

  /** Absorbs a base64-encoded byte payload (the DataChannel chunk form). */
  updateBase64(base64: string): void {
    this.update(base64ToBytes(base64));
  }

  /** Absorbs a hex string as bytes. */
  updateHex(hex: string): void {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    this.update(bytes);
  }

  /**
   * Finalizes and returns the 64-char lowercase hex SHA-256 digest. Safe to
   * call multiple times (returns the same digest).
   */
  finalizeHex(): string {
    if (!this.finalized) {
      // Append the trailing 0x80 byte.
      const bitLength = this.totalBytes * 8;
      this.buffer[this.bufferLen] = 0x80;
      this.bufferLen++;
      // If there isn't room for the 8-byte length, flush this block now.
      if (this.bufferLen > BLOCK_BYTES - 8) {
        this.buffer.fill(0, this.bufferLen, BLOCK_BYTES);
        this.processBlock(this.buffer);
        this.bufferLen = 0;
      }
      // Fill the remainder with zeros (the length is high uint32, always 0 for
      // files < 2^32 bytes on this path; real bit length is < 2^53).
      this.buffer.fill(0, this.bufferLen, BLOCK_BYTES - 8);
      // Write the 64-bit big-endian length into the last 8 bytes. JS numbers
      // can represent byte lengths up to ~9 PB safely for the low 32 bits; the
      // high 32 bits are only nonzero beyond 2^32 bytes (4 GiB) — a pathological
      // movie size we conservatively handle with wraparound arithmetic.
      const hi = Math.floor(bitLength / 0x1_0000_0000);
      const lo = bitLength >>> 0;
      const writeUint32At = (offset: number, value: number): void => {
        this.buffer[offset] = (value >>> 24) & 0xff;
        this.buffer[offset + 1] = (value >>> 16) & 0xff;
        this.buffer[offset + 2] = (value >>> 8) & 0xff;
        this.buffer[offset + 3] = value & 0xff;
      };
      writeUint32At(BLOCK_BYTES - 8, hi);
      writeUint32At(BLOCK_BYTES - 4, lo);
      this.processBlock(this.buffer);
      this.bufferLen = 0;
      this.buffer.fill(0);
      this.finalized = true;
    }
    // Emit the 256-bit state as hex.
    let out = "";
    for (let i = 0; i < 8; i++) {
      out += this.state[i].toString(16).padStart(8, "0");
    }
    return out;
  }
}

/** Decodes a base64 string (browser/mobile `atob`) into bytes. */
function base64ToBytes(base64: string): Uint8Array {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

/** Convenience one-shot: hash the whole payload and return hex. */
export function sha256Hex(payload: Uint8Array): string {
  const hasher = new IncrementalSha256();
  hasher.update(payload);
  return hasher.finalizeHex();
}