import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "test-renderer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Native platform so the hook's dynamic mediaWebRtc import path is live.
vi.mock("react-native", () => ({
  Platform: { OS: "android", Version: 0, select: (specifics: { default?: unknown }) => specifics.default },
}));

import { useMediaTransfer, type UseMediaTransferInput } from "./useMediaTransfer";
import { RTCPeerConnection } from "../testing/react-native-webrtc";

// COUPLE-023C — transfer stability regressions:
// 1. Ordinary re-renders (new input object identities every render, as the
//    readiness screen produces) and per-chunk progress updates must NOT
//    detach socket listeners or tear down the peer connection.
// 2. Sender role is derived in-session: a partner who fixes/picks the
//    movie after mount can serve a partner request immediately.
// 3. The sender gets progress feedback while serving.

const mediaSource = {
  id: "fp-12345678",
  filename: "movie.mp4",
  mimeType: "video/mp4",
  duration: 5400,
  size: 0,
};

function fakeSocket() {
  const handlers = new Map<string, (payload: never) => void>();
  const emitted: Array<{ event: string; payload: unknown }> = [];
  let offCalls = 0;
  let onCalls = 0;
  return {
    handlers,
    emitted,
    get offCalls() {
      return offCalls;
    },
    get onCalls() {
      return onCalls;
    },
    on(event: string, cb: (payload: never) => void) {
      onCalls += 1;
      handlers.set(event, cb);
      return this;
    },
    off() {
      offCalls += 1;
      return this;
    },
    emit(event: string, payload: unknown) {
      emitted.push({ event, payload });
      return true;
    },
    fire(event: string, payload: unknown) {
      handlers.get(event)?.(payload as never);
    },
  };
}

type FakeSocket = ReturnType<typeof fakeSocket>;

let latest: ReturnType<typeof useMediaTransfer> | null = null;

function Harness(props: { input: UseMediaTransferInput }): null {
  latest = useMediaTransfer(props.input);
  return null;
}

function inputFor(socket: FakeSocket, isSender: boolean): UseMediaTransferInput {
  // Fresh object/function identities on every call — exactly what the
  // readiness screen produces per render, and what used to tear the
  // transfer down through effect dependencies.
  return {
    socket: socket as never,
    isSender,
    isReceiver: !isSender,
    movieDate: { id: "movie-date-0001", mediaId: mediaSource.id, mediaSource: { ...mediaSource } },
    resolveLocalUri: isSender
      ? async () => ({ ok: true as const, uri: "file:///exists-movie.mp4" })
      : undefined,
    onVerified: () => {},
  };
}

async function flush(ms = 30): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

describe("useMediaTransfer (COUPLE-023C)", () => {
  beforeEach(() => {
    RTCPeerConnection.created.length = 0;
    latest = null;
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it("derives sender role in-session and survives re-renders + progress updates", async () => {
    const socket = fakeSocket();
    const root = createRoot();
    // Mount WITHOUT the movie (receiver), as when the screen first opens.
    act(() => {
      root.render(<Harness input={inputFor(socket, false)} />);
    });
    await flush();
    const onCallsAfterMount = socket.onCalls;
    expect(onCallsAfterMount).toBe(3);

    // The user fixes/picks the movie in-session: now sender-capable.
    act(() => {
      root.render(<Harness input={inputFor(socket, true)} />);
    });
    await flush();

    // Partner requests the movie; this device must serve it now.
    await act(async () => {
      socket.fire("transfer:state", {
        movieDateId: "movie-date-0001",
        fromRole: "receiver",
        transferId: "transfer-00000001",
        state: "signaling",
      });
    });
    await flush(80);

    // Accept was emitted and a peer connection exists with an offer sent.
    expect(socket.emitted.some((e) => e.event === "transfer:accept")).toBe(true);
    expect(
      socket.emitted.some(
        (e) => e.event === "webrtc:signal" && (e.payload as { type?: string }).type === "offer",
      ),
    ).toBe(true);
    const pc = RTCPeerConnection.created[RTCPeerConnection.created.length - 1];
    expect(pc).toBeTruthy();
    expect(pc?.closed).toBe(false);
    // Sender-side feedback is visible while serving.
    expect(latest?.view.kind).toBe("transferring");
    if (latest?.view.kind === "transferring") {
      expect(latest.view.role).toBe("sender");
    }

    // Ordinary re-renders with fresh identities (progress-driven renders
    // look exactly like this) must not detach listeners or close the PC.
    for (let i = 0; i < 5; i += 1) {
      act(() => {
        root.render(<Harness input={inputFor(socket, true)} />);
      });
      await flush(10);
    }
    expect(socket.onCalls).toBe(onCallsAfterMount);
    expect(socket.offCalls).toBe(0);
    expect(pc?.closed).toBe(false);

    // Channel opens and chunks flow; progress updates re-render the hook
    // but the connection stays up and sending completes.
    const channel = pc?.channels[0];
    await act(async () => {
      channel?._open();
    });
    await vi.waitFor(
      () => {
        const kinds = (channel?.sent ?? []).map(
          (raw) => (JSON.parse(raw) as { kind: string }).kind,
        );
        expect(kinds).toContain("complete");
      },
      { timeout: 10_000, interval: 20 },
    );
    expect(pc?.closed).toBe(false);
    expect(socket.offCalls).toBe(0);

    act(() => {
      root.unmount();
    });
    // Teardown happens on unmount, and only then.
    expect(socket.offCalls).toBeGreaterThan(0);
    expect(pc?.closed).toBe(true);
  });

  it("receiver requesting state survives re-renders and can cancel", async () => {
    const socket = fakeSocket();
    const root = createRoot();
    act(() => {
      root.render(<Harness input={inputFor(socket, false)} />);
    });
    await flush();

    await act(async () => {
      latest?.start();
    });
    expect(latest?.view).toMatchObject({ kind: "requesting", role: "receiver" });
    expect(socket.emitted.some((e) => e.event === "transfer:request")).toBe(true);

    for (let i = 0; i < 3; i += 1) {
      act(() => {
        root.render(<Harness input={inputFor(socket, false)} />);
      });
      await flush(10);
    }
    expect(latest?.view.kind).toBe("requesting");
    expect(socket.offCalls).toBe(0);

    await act(async () => {
      latest?.cancel();
    });
    expect(latest?.view.kind).toBe("cancelled");
    act(() => {
      root.unmount();
    });
  });

  it("fails requesting with a clear error when the partner never accepts", async () => {
    vi.useFakeTimers();
    const socket = fakeSocket();
    const root = createRoot();
    act(() => {
      root.render(<Harness input={inputFor(socket, false)} />);
    });
    await act(async () => {
      latest?.start();
    });
    expect(latest?.view.kind).toBe("requesting");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(25_000);
    });
    expect(latest?.view.kind).toBe("failed");
    if (latest?.view.kind === "failed") {
      expect(latest.view.reason).toContain("Could not connect directly");
    }
    act(() => {
      root.unmount();
    });
  });
});
