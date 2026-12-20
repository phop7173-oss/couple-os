import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RTCPeerConnection } from "../testing/react-native-webrtc";
import { MediaWebRtcTransfer } from "./mediaWebRtc";
import type { TransferLog } from "./mediaTransfer";
import { CONNECTION_TIMEOUT_MESSAGE } from "./iceConfig";

// COUPLE-023C — native-adapter wiring regressions, exercised against the
// node react-native-webrtc stub: ICE servers must reach the peer
// connection, early signals must be queued (not dropped), a doomed
// connection must fail with a clear error instead of hanging, and sender
// pumping must be serialized so duplicate seq numbers are impossible.

const META = { transferId: "tx-00000001", movieDateId: "movie-date-0001", mediaId: "fp-abc123" };

function fakeSocket() {
  const emitted: Array<{ event: string; payload: unknown }> = [];
  return {
    emitted,
    emit: (event: string, payload: unknown) => {
      emitted.push({ event, payload });
      return true;
    },
  };
}

function makeTransfer(
  options: { connectionTimeoutMs?: number } = {},
): {
  transfer: MediaWebRtcTransfer;
  socket: ReturnType<typeof fakeSocket>;
  logs: TransferLog[];
  connectionStates: string[];
  pc: RTCPeerConnection;
} {
  const socket = fakeSocket();
  const logs: TransferLog[] = [];
  const connectionStates: string[] = [];
  const transfer = new MediaWebRtcTransfer(
    socket as never,
    META,
    null,
    {
      onState: (log) => logs.push(log),
      onConnectionState: (state) => connectionStates.push(state),
    },
    options,
  );
  const pc = RTCPeerConnection.created[RTCPeerConnection.created.length - 1] as RTCPeerConnection;
  return { transfer, socket, logs, connectionStates, pc };
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("MediaWebRtcTransfer (COUPLE-023C)", () => {
  beforeEach(() => {
    RTCPeerConnection.created.length = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("constructs the peer connection WITH ICE servers (never host-only)", () => {
    const { pc } = makeTransfer();
    const config = pc.config as { iceServers?: Array<{ urls: string[] }> };
    expect(config.iceServers).toBeTruthy();
    expect(config.iceServers?.length).toBeGreaterThan(0);
    expect(config.iceServers?.[0]?.urls[0]).toMatch(/^stun:/);
  });

  it("queues an offer that arrives before the receiver is armed, then answers it", async () => {
    const { transfer, socket, pc } = makeTransfer();
    // Offer + ICE arrive BEFORE startReceiver (the offer-before-receiver race).
    transfer.receiveSignal({
      movieDateId: META.movieDateId,
      fromRole: "sender",
      signal: { ...META, type: "offer", sdp: "remote-offer" },
    });
    transfer.receiveSignal({
      movieDateId: META.movieDateId,
      fromRole: "sender",
      signal: { ...META, type: "ice", candidate: "candidate:1", candidateMid: "0" },
    });
    await flush();
    expect(pc.remoteDescriptions).toHaveLength(0);

    transfer.startReceiver({
      cache: {
        append: async () => ({ status: "ok" as const }),
        byteLength: async () => 0,
        verifyAndPromote: async () => ({ status: "ok" as const }),
        discard: async () => {},
      },
      metadata: {
        transferId: META.transferId,
        mediaId: META.mediaId,
        filename: "movie.mp4",
        mimeType: "video/mp4",
        size: 10,
        totalChunks: 1,
      },
    });
    await flush();

    // The queued offer was applied and answered; queued ICE followed it.
    expect(pc.remoteDescriptions).toHaveLength(1);
    expect(pc.remoteDescriptions[0]?.sdp).toBe("remote-offer");
    expect(pc.iceCandidates).toHaveLength(1);
    const answer = socket.emitted.find(
      (e) => (e.payload as { type?: string }).type === "answer",
    );
    expect(answer).toBeTruthy();
    transfer.teardown();
  });

  it("fails with a clear retryable error when the connection times out", async () => {
    vi.useFakeTimers();
    const { transfer, logs, connectionStates, pc } = makeTransfer({
      connectionTimeoutMs: 25_000,
    });
    transfer.startReceiver({
      cache: {
        append: async () => ({ status: "ok" as const }),
        byteLength: async () => 0,
        verifyAndPromote: async () => ({ status: "ok" as const }),
        discard: async () => {},
      },
      metadata: {
        transferId: META.transferId,
        mediaId: META.mediaId,
        filename: "movie.mp4",
        mimeType: "video/mp4",
        size: 10,
        totalChunks: 1,
      },
    });
    expect(connectionStates).toContain("checking");
    // ICE never connects (e.g. CGNAT pair without TURN): no silent hang.
    await vi.advanceTimersByTimeAsync(25_000);
    const failed = logs.find((log) => log.state === "failed");
    expect(failed?.reason).toBe(CONNECTION_TIMEOUT_MESSAGE);
    expect(connectionStates).toContain("failed");
    expect(pc.closed).toBe(true);
  });

  it("does not time out once the connection establishes", async () => {
    vi.useFakeTimers();
    const { transfer, logs, pc } = makeTransfer({ connectionTimeoutMs: 25_000 });
    transfer.startReceiver({
      cache: {
        append: async () => ({ status: "ok" as const }),
        byteLength: async () => 0,
        verifyAndPromote: async () => ({ status: "ok" as const }),
        discard: async () => {},
      },
      metadata: {
        transferId: META.transferId,
        mediaId: META.mediaId,
        filename: "movie.mp4",
        mimeType: "video/mp4",
        size: 10,
        totalChunks: 1,
      },
    });
    pc._setConnectionState("connected");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(logs.some((log) => log.state === "failed")).toBe(false);
    transfer.teardown();
  });

  it("surfaces an ICE failure immediately instead of waiting out the timeout", async () => {
    const { transfer, logs, pc } = makeTransfer({ connectionTimeoutMs: 25_000 });
    transfer.startReceiver({
      cache: {
        append: async () => ({ status: "ok" as const }),
        byteLength: async () => 0,
        verifyAndPromote: async () => ({ status: "ok" as const }),
        discard: async () => {},
      },
      metadata: {
        transferId: META.transferId,
        mediaId: META.mediaId,
        filename: "movie.mp4",
        mimeType: "video/mp4",
        size: 10,
        totalChunks: 1,
      },
    });
    pc._setConnectionState("failed");
    await flush();
    const failed = logs.find((log) => log.state === "failed");
    expect(failed?.reason).toContain("direct connection");
    expect(pc.closed).toBe(true);
  });

  it("serializes sender pumping: re-entrant callbacks never duplicate seq", async () => {
    const { transfer, pc } = makeTransfer();
    const total = 600_000; // 3 chunks at 256 KiB
    const data = new Uint8Array(total).fill(7);
    let reads = 0;
    await transfer.startSender({
      reader: {
        size: async () => total,
        read: async (offset: number, length: number) => {
          reads += 1;
          // Slow reads widen the re-entrancy window the old pump raced in.
          await new Promise((resolve) => setTimeout(resolve, 5));
          return data.slice(offset, offset + length);
        },
      },
    });
    const channel = pc.channels[0];
    expect(channel).toBeTruthy();
    // Fire open + several bufferedamountlow callbacks concurrently.
    channel?._open();
    channel?.onbufferedamountlow?.({});
    channel?.onbufferedamountlow?.({});
    channel?.onbufferedamountlow?.({});
    // Base64 + SHA-256 over 256 KiB chunks is CPU work; wait for completion
    // rather than assuming a fixed duration.
    await vi.waitFor(
      () => {
        expect((channel?.sent ?? []).length).toBe(5);
      },
      { timeout: 10_000, interval: 20 },
    );

    const chunks = (channel?.sent ?? [])
      .map((raw) => JSON.parse(raw) as { kind: string; chunk?: { seq: number } })
      .filter((message) => message.kind === "chunk");
    expect(chunks.map((message) => message.chunk?.seq)).toEqual([0, 1, 2]);
    expect(reads).toBe(3);
    const kinds = (channel?.sent ?? []).map(
      (raw) => (JSON.parse(raw) as { kind: string }).kind,
    );
    expect(kinds).toEqual(["chunk", "chunk", "chunk", "hash", "complete"]);
    transfer.teardown();
  });
});
