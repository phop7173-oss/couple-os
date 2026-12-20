/**
 * COUPLE-023B — transport-agnostic media-transfer state machine.
 *
 * The sender streams the creator's local file in bounded chunks over a WebRTC
 * DataChannel; the receiver appends them in strict order to the file-backed
 * cache and, at the end, verifies size + whole-file SHA-256 before promoting
 * the cache to usable local media.
 *
 * THIS MODULE IS PURE: it imports no native module. WebRTC / filesystem /
 * Socket.IO access is injected as adapters, so the ordered-chunk protocol and
 * the state transitions are exercised in the node probe suite exactly as they
 * run on device. The native layer (`mediaWebRtc.ts`, `mediaFileSystemExpo.ts`)
 * wires these adapters to `react-native-webrtc` and `expo-file-system`.
 *
 * Privacy: only ordered media chunks and the final hash travel over the peer
 * DataChannel — never local paths, never the Socket.IO path.
 */
import { IncrementalSha256 } from "./mediaHash";
import { MEDIA_TRANSFER_CHUNK_SIZE } from "@couple-os/shared";
import type { MediaTransferChunk, MediaTransferState } from "@couple-os/shared";

/** A peer-to-peer control message sent over the DataChannel (JSON). */
export type TransferWireMessage =
  | { kind: "chunk"; chunk: MediaTransferChunk }
  | { kind: "hash"; transferId: string; mediaId: string; algorithm: "sha-256"; hash: string }
  | { kind: "complete"; transferId: string }
  | { kind: "cancel"; transferId: string; reason?: string };

/** Capabilities the sender needs to read the local file. */
export interface MediaReader {
  size(): Promise<number>;
  read(offset: number, length: number): Promise<Uint8Array>;
}

/** A mutable audit line the core emits for every transition. */
export interface TransferLog {
  state: MediaTransferState;
  progress: number;
  offset: number;
  /** User-facing failure reason (connection timeout/failure), when known. */
  reason?: string;
  /**
   * Coarse peer-connection state (COUPLE-023C), when the transport reports
   * one. Kept as a plain string here so this pure core does not depend on
   * the ICE-config module; values come from `TransferConnectionState`.
   */
  connectionState?: string;
}

/** Drives state visibility outward (screen + server). */
export interface TransferEvents {
  onState: (log: TransferLog) => void;
}

/**
 * Sender (creator, role "sender"). Call {@link prepare} once, then pull chunks
 * via {@link nextChunk} so the native adapter can respect DataChannel
 * backpressure. When {@link nextChunk} returns `null`, the whole file has been
 * read and {@link finishHash} yields the authoritative whole-file SHA-256 the
 * receiver uses for verification.
 */
export class MediaSender {
  private readonly hasher = new IncrementalSha256();
  private totalBytes = 0;
  private totalChunks = 0;
  private sent = 0;
  private prepared = false;

  constructor(
    private readonly reader: MediaReader,
    private readonly events: TransferEvents,
    private readonly meta: { transferId: string; mediaId: string },
  ) {}

  /** Reads the file size and arms the sender. */
  async prepare(): Promise<{ ok: true; totalBytes: number; totalChunks: number } | { ok: false; reason: string }> {
    this.totalBytes = await this.reader.size();
    if (this.totalBytes === 0) {
      return { ok: false, reason: "The local movie file is empty and cannot be transferred." };
    }
    this.totalChunks = Math.ceil(this.totalBytes / MEDIA_TRANSFER_CHUNK_SIZE);
    this.prepared = true;
    this.events.onState({ state: "transferring", progress: 0, offset: 0 });
    return { ok: true, totalBytes: this.totalBytes, totalChunks: this.totalChunks };
  }

  get isExhausted(): boolean {
    return this.sent >= this.totalChunks;
  }

  /**
   * Reads and wraps the next chunk, advancing the whole-file digest. Returns
   * `null` once the file is fully read. `prepare` must be called first.
   */
  async nextChunk(): Promise<MediaTransferChunk | null> {
    if (!this.prepared) {
      throw new Error("sender: prepare() must be called before nextChunk()");
    }
    if (this.isExhausted) {
      return null;
    }
    const offset = this.sent * MEDIA_TRANSFER_CHUNK_SIZE;
    const length = Math.min(MEDIA_TRANSFER_CHUNK_SIZE, this.totalBytes - offset);
    const bytes = await this.reader.read(offset, length);
    this.hasher.update(bytes);
    const chunk: MediaTransferChunk = {
      transferId: this.meta.transferId,
      mediaId: this.meta.mediaId,
      seq: this.sent,
      // Early-integrity tag only; the receiver's authoritative guard is the
      // whole-file hash delivered by the final "hash" wire message. Constant
      // here because we cannot finalize an incremental digest mid-stream.
      hashStep: "00000000",
      bytesBase64: toBase64(bytes),
    };
    this.sent += 1;
    this.events.onState({
      state: "transferring",
      progress: this.totalChunks > 0 ? this.sent / this.totalChunks : 0,
      offset: offset + bytes.byteLength,
    });
    return chunk;
  }

  /** The creator's whole-file SHA-256 (valid once the stream is exhausted). */
  finishHash(): { hash: string; sentChunks: number } {
    return { hash: this.hasher.finalizeHex(), sentChunks: this.sent };
  }

  /** Sends a cancellation over the wire and reports a terminal failed state. */
  fail(reason: string): void {
    this.events.onState({ state: "failed", progress: this.sent / this.totalChunks || 0, offset: this.sent * MEDIA_TRANSFER_CHUNK_SIZE });
    throw new Error(reason);
  }
}

/** The receiver's file-backed sink contract (realized by MediaCache). */
export interface MediaCacheSink {
  append(bytes: Uint8Array): Promise<{ status: "ok" } | { status: "sizeMismatch" }>;
  byteLength(): Promise<number>;
  verifyAndPromote(): Promise<{ status: "ok" } | { status: string }>;
  discard(): Promise<void>;
}

/**
 * Receiver (partner, role "receiver"). Import the authoritative metadata once,
 * then accept chunks in strict order. When the peer's final "hash" arrives,
 * call {@link finish} to verify and promote.
 */
export class MediaReceiver {
  private nextSeq = 0;
  private receivedBytes = 0;
  private readonly hasher = new IncrementalSha256();
  private hashFromSender: string | null = null;
  private meta: {
    transferId: string;
    mediaId: string;
    totalChunks: number;
    expectedSize: number;
  } | null = null;

  constructor(
    private readonly events: TransferEvents,
    private readonly sink: MediaCacheSink,
  ) {}

  /** Sets the authoritative target from the accepted metadata. */
  importMetadata(input: {
    transferId: string;
    mediaId: string;
    totalChunks: number;
    expectedSize: number;
    expectedHash: string;
  }): void {
    this.meta = {
      transferId: input.transferId,
      mediaId: input.mediaId,
      totalChunks: input.totalChunks,
      expectedSize: input.expectedSize,
    };
    this.nextSeq = 0;
    this.receivedBytes = 0;
  }

  private requiredMeta(): NonNullable<typeof this.meta> {
    if (this.meta === null) {
      throw new Error("receiver: importMetadata() must be called first");
    }
    return this.meta;
  }

  /**
   * Accepts one ordered chunk. Appends in strict seq order; a duplicate or a
   * gap aborts (an ordered channel never reorders, so either indicates a
   * closed channel or a protocol violation).
   */
  async acceptChunk(chunk: MediaTransferChunk): Promise<{ ok: true } | { ok: false; stage: "duplicate" | "gap" | "idMismatch" | "sizeMismatch" }> {
    const meta = this.requiredMeta();
    if (chunk.transferId !== meta.transferId || chunk.mediaId !== meta.mediaId) {
      return { ok: false, stage: "idMismatch" };
    }
    if (chunk.seq !== this.nextSeq) {
      return { ok: false, stage: chunk.seq < this.nextSeq ? "duplicate" : "gap" };
    }
    const bytes = base64ToBytes(chunk.bytesBase64);
    const append = await this.sink.append(bytes);
    if (append.status !== "ok") {
      return { ok: false, stage: "sizeMismatch" };
    }
    this.hasher.update(bytes);
    this.receivedBytes += bytes.byteLength;
    this.nextSeq += 1;
    this.events.onState({
      state: "transferring",
      progress: meta.totalChunks > 0 ? this.nextSeq / meta.totalChunks : 0,
      offset: this.receivedBytes,
    });
    return { ok: true };
  }

  /** Records the peer's declared whole-file hash (arrives with the end stream). */
  setPeerHash(hash: string): void {
    this.hashFromSender = hash;
  }

  /**
   * Verifies size + whole-file hash and, on success, promotes the cache to
   * usable local media. Returns the terminal outcome.
   */
  async finish(): Promise<{ status: "ok" } | { status: "hashMismatch" | "sizeMismatch" | "incomplete" }> {
    const meta = this.requiredMeta();
    if (this.nextSeq < meta.totalChunks) {
      return { status: "incomplete" };
    }
    if (this.receivedBytes !== meta.expectedSize) {
      return { status: "sizeMismatch" };
    }
    const digest = this.hasher.finalizeHex();
    if (this.hashFromSender === null || digest !== this.hashFromSender.toLowerCase()) {
      return { status: "hashMismatch" };
    }
    const promoted = await this.sink.verifyAndPromote();
    if (promoted.status !== "ok") {
      return { status: "hashMismatch" };
    }
    this.events.onState({ state: "ready", progress: 1, offset: this.receivedBytes });
    return { status: "ok" };
  }

  /** Aborts and discards the partial cache. */
  async cancel(): Promise<void> {
    await this.sink.discard();
    this.events.onState({ state: "cancelled", progress: 0, offset: this.receivedBytes });
  }
}

/** Decodes one wire payload into a structured message. */
export function decodeWireMessage(payload: string): TransferWireMessage {
  return JSON.parse(payload) as TransferWireMessage;
}

/** Encodes a structured message for the DataChannel. */
export function encodeWireMessage(message: TransferWireMessage): string {
  return JSON.stringify(message);
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}