import { describe, expect, it } from "vitest";
import { MEDIA_TRANSFER_CHUNK_SIZE } from "@couple-os/shared";
import { sha256Hex } from "./mediaHash";
import { MediaReceiver, MediaSender, decodeWireMessage, encodeWireMessage } from "./mediaTransfer";
import type { MediaCacheSink, MediaReader, TransferEvents, TransferWireMessage } from "./mediaTransfer";

const TRANSFER_ID = "transfer-abc123";
const MEDIA_ID = "fp-fixed";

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

/** Byte-array backed reader (slices without copying). */
function readerFor(payload: Uint8Array): MediaReader {
  return {
    size: async () => payload.length,
    read: async (offset, length) => payload.slice(offset, offset + length),
  };
}

/** In-memory sink that mirrors MediaCache's contract. */
function sinkFor(payload: Uint8Array): MediaCacheSink & { appended: Uint8Array[]; promoted: boolean } {
  const appendedChunks: Uint8Array[] = [];
  return {
    appended: appendedChunks,
    promoted: false,
    append: async (bytes) => {
      const current = appendedChunks.reduce((n, c) => n + c.length, 0);
      if (current + bytes.length > payload.length) return { status: "sizeMismatch" as const };
      appendedChunks.push(bytes);
      return { status: "ok" as const };
    },
    byteLength: async () => appendedChunks.reduce((n, c) => n + c.length, 0),
    verifyAndPromote: async () => {
      const all = new Uint8Array(appendedChunks.reduce((n, c) => n + c.length, 0));
      let off = 0;
      for (const c of appendedChunks) {
        all.set(c, off);
        off += c.length;
      }
      return sha256Hex(all) === sha256Hex(payload)
        ? { status: "ok" as const }
        : { status: "hashMismatch" as const };
    },
    discard: async () => {
      appendedChunks.length = 0;
    },
  };
}

function collectStates() {
  const logs: Array<{ state: string; progress: number }> = [];
  return {
    logs,
    events: { onState: (log: { state: string; progress: number; offset: number }) => logs.push(log) } as TransferEvents,
  };
}

function runTransfer(payload: Uint8Array): Promise<{ ok: boolean; receiverLogs: Array<{ state: string; progress: number }> }> {
  return (async () => {
    const senderState = collectStates();
    const sender = new MediaSender(readerFor(payload), senderState.events, {
      transferId: TRANSFER_ID,
      mediaId: MEDIA_ID,
    });
    const prepared = await sender.prepare();
    if (!prepared.ok) {
      return { ok: false, receiverLogs: [] };
    }
    const receiverState = collectStates();
    const receiver = new MediaReceiver(receiverState.events, sinkFor(payload));
    receiver.importMetadata({
      transferId: TRANSFER_ID,
      mediaId: MEDIA_ID,
      totalChunks: prepared.totalChunks,
      expectedSize: payload.length,
      expectedHash: sha256Hex(payload),
    });
    let chunk = await sender.nextChunk();
    while (chunk !== null) {
      const accepted = await receiver.acceptChunk(chunk);
      if (!accepted.ok) {
        return { ok: false, receiverLogs: receiverState.logs };
      }
      chunk = await sender.nextChunk();
    }
    receiver.setPeerHash(sender.finishHash().hash);
    const outcome = await receiver.finish();
    return { ok: outcome.status === "ok", receiverLogs: receiverState.logs };
  })();
}

describe("MediaSender/MediaReceiver over a reliable ordered channel (COUPLE-023B)", () => {
  it("transfers a whole file, verifies SHA-256, and reaches ready", async () => {
    const payload = lcg(1, 1024 * 1024 + 123);
    const sender = new MediaSender(readerFor(payload), collectStates().events, {
      transferId: TRANSFER_ID,
      mediaId: MEDIA_ID,
    });
    const prepared = await sender.prepare();
    if (!prepared.ok) {
      throw new Error("prepare failed");
    }
    expect(prepared.totalChunks).toBe(Math.ceil(payload.length / MEDIA_TRANSFER_CHUNK_SIZE));

    const receiverState = collectStates();
    const receiver = new MediaReceiver(receiverState.events, sinkFor(payload));
    receiver.importMetadata({
      transferId: TRANSFER_ID,
      mediaId: MEDIA_ID,
      totalChunks: prepared.totalChunks,
      expectedSize: payload.length,
      expectedHash: sha256Hex(payload),
    });
    let chunk = await sender.nextChunk();
    while (chunk !== null) {
      expect((await receiver.acceptChunk(chunk)).ok).toBe(true);
      chunk = await sender.nextChunk();
    }
    receiver.setPeerHash(sender.finishHash().hash);
    const outcome = await receiver.finish();
    expect(outcome.status).toBe("ok");
    expect(receiverState.logs.at(-1)?.state).toBe("ready");
    expect(receiverState.logs.at(-1)?.progress).toBe(1);
  });

  it("the helper reports ok for a small deterministic payload", async () => {
    const result = await runTransfer(lcg(1, 5000));
    expect(result.ok).toBe(true);
    expect(result.receiverLogs.at(-1)?.state).toBe("ready");
  });

  it("rejects a chunk whose media/transfer id does not match", async () => {
    const payload = lcg(1, 5000);
    const sender = new MediaSender(readerFor(payload), collectStates().events, {
      transferId: TRANSFER_ID,
      mediaId: MEDIA_ID,
    });
    const prepared = await sender.prepare();
    if (!prepared.ok) {
      throw new Error("prepare failed");
    }
    const receiver = new MediaReceiver(collectStates().events, sinkFor(payload));
    receiver.importMetadata({
      transferId: TRANSFER_ID,
      mediaId: MEDIA_ID,
      totalChunks: prepared.totalChunks,
      expectedSize: payload.length,
      expectedHash: sha256Hex(payload),
    });
    const chunk = (await sender.nextChunk())!;
    const evil = { ...chunk, mediaId: "fp-wrong" };
    const accepted = await receiver.acceptChunk(evil);
    expect(accepted.ok).toBe(false);
    expect((accepted as { stage?: string }).stage).toBe("idMismatch");
  });

  it("rejects a duplicate seq (protocol guard)", async () => {
    const payload = new Uint8Array([1, 2, 3, 4]);
    const sender = new MediaSender(readerFor(payload), collectStates().events, {
      transferId: TRANSFER_ID,
      mediaId: MEDIA_ID,
    });
    const prepared = await sender.prepare();
    if (!prepared.ok) {
      throw new Error("prepare failed");
    }
    const receiver = new MediaReceiver(collectStates().events, sinkFor(payload));
    receiver.importMetadata({
      transferId: TRANSFER_ID,
      mediaId: MEDIA_ID,
      totalChunks: prepared.totalChunks,
      expectedSize: payload.length,
      expectedHash: sha256Hex(payload),
    });
    const chunk = (await sender.nextChunk())!;
    expect((await receiver.acceptChunk(chunk)).ok).toBe(true);
    const duplicate = await receiver.acceptChunk(chunk);
    expect(duplicate.ok).toBe(false);
    expect((duplicate as { stage?: string }).stage).toBe("duplicate");
  });

  it("finish reports incomplete when not all chunks arrived", async () => {
    const payload = lcg(1, 2000);
    const receiver = new MediaReceiver(collectStates().events, sinkFor(payload));
    receiver.importMetadata({
      transferId: TRANSFER_ID,
      mediaId: MEDIA_ID,
      totalChunks: 2,
      expectedSize: payload.length,
      expectedHash: sha256Hex(payload),
    });
    const outcome = await receiver.finish();
    expect(outcome.status).toBe("incomplete");
  });

  it("finish reports hashMismatch when the peer hash differs", async () => {
    const payload = lcg(1, 3000);
    const sender = new MediaSender(readerFor(payload), collectStates().events, {
      transferId: TRANSFER_ID,
      mediaId: MEDIA_ID,
    });
    const prepared = await sender.prepare();
    if (!prepared.ok) {
      throw new Error("prepare failed");
    }
    const receiver = new MediaReceiver(collectStates().events, sinkFor(payload));
    receiver.importMetadata({
      transferId: TRANSFER_ID,
      mediaId: MEDIA_ID,
      totalChunks: prepared.totalChunks,
      expectedSize: payload.length,
      expectedHash: sha256Hex(payload),
    });
    let chunk = await sender.nextChunk();
    while (chunk !== null) {
      await receiver.acceptChunk(chunk);
      chunk = await sender.nextChunk();
    }
    receiver.setPeerHash(sha256Hex(lcg(2, 32)));
    const outcome = await receiver.finish();
    expect(outcome.status).toBe("hashMismatch");
  });

  it("decode/encode wire messages round-trip", () => {
    const msg: TransferWireMessage = {
      kind: "chunk",
      chunk: {
        transferId: TRANSFER_ID,
        mediaId: MEDIA_ID,
        seq: 0,
        hashStep: "00000000",
        bytesBase64: "aGVsbG8=",
      },
    };
    expect(decodeWireMessage(encodeWireMessage(msg))).toEqual(msg);
  });
});