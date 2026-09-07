/**
 * COUPLE-023B — in-app WebRTC media-transfer orchestration for a Movie Date.
 *
 * Bridges the server-coordinated transfer lifecycle (request/accept/state/
 * signaling events) to the native {@link MediaWebRtcTransfer} transport and
 * the file-backed {@link MediaCache}, so the partner without the fixed movie
 * can "Get movie" → download → verify → become ready, and the partner with
 * the movie serves it without ever duplicating it. Either partner may be
 * sender or receiver.
 *
 * This is React/device-only glue. All ordering/hash/verify/promote logic lives
 * in the pure, node-tested core (`mediaTransfer.ts`, `mediaCache.ts`); this
 * hook only wires socket events to that core and reflects progress to the UI.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import type { MovieDateSocket } from "./realtime";

/**
 * WebRTC/DataChannel media transfer is native-only. The web build must not
 * import `react-native-webrtc` (it would fail), so the module is dynamically
 * imported only when running on a native platform.
 */
const IS_NATIVE = Platform.OS === "android" || Platform.OS === "ios";
import type { MediaSource, MediaTransferStateBroadcast, WebRtcSignalRelay } from "@couple-os/shared";
import { MEDIA_TRANSFER_CHUNK_SIZE } from "@couple-os/shared";
import { createExpoMediaFileAdapter, localSourceForPromotedMedia, fileMediaReader } from "./mediaFileSystemExpo";
import type { MediaWebRtcTransfer } from "./mediaWebRtc";
import type { TransferLog } from "./mediaTransfer";
import { MediaCache } from "./mediaCache";
import type { LocalMediaSource } from "./localMedia";
import { Paths } from "expo-file-system";

export type MediaTransferViewState =
  | { kind: "idle" }
  | { kind: "requesting" }
  | { kind: "transferring"; progress: number }
  | { kind: "ready"; source: LocalMediaSource }
  | { kind: "failed"; reason?: string }
  | { kind: "cancelled" };

export interface UseMediaTransferInput {
  socket: MovieDateSocket | null;
  /** True when this partner has the fixed movie locally (sender/server). */
  isSender: boolean;
  /** True when this partner needs to acquire the fixed movie (receiver). */
  isReceiver: boolean;
  movieDate: {
    id: string;
    /** The Movie Date's FIXED media fingerprint (`MediaSource.id`). */
    mediaId: string;
    mediaSource: MediaSource | null;
  };
  /**
   * For the sender only: resolves the `file://` URI of the fixed movie already
   * selected on this device. The sender keeps using this same file.
   */
  resolveLocalUri?: () => Promise<{ ok: true; uri: string } | { ok: false; reason: string }>;
  /** Called when the delivered copy is verified + promoted. */
  onVerified?: (source: LocalMediaSource) => void;
}

function randomTransferId(): string {
  const bytes = new Uint8Array(16);
  const rng = globalThis.crypto;
  if (typeof rng?.getRandomValues === "function") {
    rng.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `tx-${hex}`;
}

/**
 * Drives one WebRTC media-transfer session for the current device based on its
 * role (creator sender vs. partner receiver). Exposes the lifecycle + progress
 * for the readiness UI and the cancel action.
 */
export function useMediaTransfer(input: UseMediaTransferInput): {
  view: MediaTransferViewState;
  start: () => void;
  cancel: () => void;
} {
  const { socket, isSender, isReceiver, movieDate } = input;
  const [view, setView] = useState<MediaTransferViewState>({ kind: "idle" });
  const sessionRef = useRef<MediaWebRtcTransfer | null>(null);
  const transferIdRef = useRef<string | null>(null);
  const acceptMetaRef = useRef<{
    filename: string;
    mimeType: string;
    finalKey: string;
    transferId: string;
  } | null>(null);
  const pendingSignalsRef = useRef<WebRtcSignalRelay[]>([]);
  const onVerifiedRef = useRef(input.onVerified);
  onVerifiedRef.current = input.onVerified;

  const teardown = useCallback(() => {
    sessionRef.current?.teardown();
    sessionRef.current = null;
    transferIdRef.current = null;
    acceptMetaRef.current = null;
    pendingSignalsRef.current = [];
  }, []);

  /** Reflects a pure-core TransferLog into the UI, resolving promoted media. */
  const onState = useCallback(
    async (log: TransferLog) => {
      if (log.state === "transferring") {
        setView({ kind: "transferring", progress: log.progress });
      } else if (log.state === "failed") {
        setView({ kind: "failed" });
      } else if (log.state === "cancelled") {
        setView({ kind: "cancelled" });
      } else if (log.state === "ready") {
        const meta = acceptMetaRef.current;
        if (meta !== null) {
          const promoted = await localSourceForPromotedMedia({
            finalKey: meta.finalKey,
            filename: meta.filename,
            mimeType: meta.mimeType,
          });
          if (promoted.ok) {
            setView({ kind: "ready", source: promoted.source });
            onVerifiedRef.current?.(promoted.source);
          } else {
            setView({ kind: "failed", reason: promoted.reason });
          }
        }
      }
    },
    [],
  );

  /** Creates/updates the live session that owns signaling for this transfer. */
  const createSession = useCallback(
    async (transferId: string, mediaId: string): Promise<MediaWebRtcTransfer | null> => {
      if (socket === null || !IS_NATIVE) {
        return null;
      }
      const { MediaWebRtcTransfer } = await import("./mediaWebRtc");
      const session = new MediaWebRtcTransfer(
        socket,
        { transferId, movieDateId: movieDate.id, mediaId },
        { emit: (update) => socket.emit("transfer:state", update) },
        { onState },
      );
      sessionRef.current = session;
      for (const sig of pendingSignalsRef.current) {
        session.receiveSignal(sig);
      }
      pendingSignalsRef.current = [];
      return session;
    },
    [socket, movieDate.id, onState],
  );

  // Sender (has local movie) path: serve the fixed local file.
  const serve = useCallback(
    async (mediaId: string) => {
      const transferId = transferIdRef.current;
      if (
        transferId === null ||
        socket === null ||
        movieDate.mediaSource === null ||
        input.resolveLocalUri === undefined
      ) {
        return;
      }
      const mediaSource = movieDate.mediaSource;
      const resolved = await input.resolveLocalUri();
      if (!resolved.ok) {
        setView({ kind: "failed", reason: resolved.reason });
        return;
      }
      const opener = fileMediaReader({ uri: resolved.uri });
      if (!opener.ok) {
        setView({ kind: "failed", reason: opener.reason });
        return;
      }
      const size = await opener.reader.size();
      const totalChunks = Math.max(1, Math.ceil(size / MEDIA_TRANSFER_CHUNK_SIZE));
      // Accept first so the receiver learns the true size and is listening for
      // the offer; then create the offer. Server relays accepted before signal.
      socket.emit("transfer:accept", {
        movieDateId: movieDate.id,
        transferId,
        mediaId,
        metadata: {
          transferId,
          mediaId,
          filename: mediaSource.filename,
          mimeType: mediaSource.mimeType,
          size,
          totalChunks,
        },
      });
      const session = await createSession(transferId, mediaId);
      if (session === null) {
        return;
      }
      await session.startSender({ reader: opener.reader });
    },
    [socket, movieDate.id, movieDate, input.resolveLocalUri, createSession],
  );

  // Receiver (needs local movie) path: acquire the fixed media.
  const acquire = useCallback(
    async (mediaId: string, transferId: string, payload: {
      filename: string;
      mimeType: string;
      size: number;
      totalChunks: number;
    }) => {
      if (socket === null || movieDate.mediaSource === null) {
        return;
      }
      const fs = createExpoMediaFileAdapter();
      const finalKey = `media-${mediaId}.mp4`;
      const finalUri = `${Paths.document.uri}/${finalKey}`;
      const cache = new MediaCache(fs, {
        tempKey: `transfer-${transferId}.tmp`,
        finalKey,
        finalUri,
        filename: payload.filename,
        mimeType: payload.mimeType,
        expectedSize: payload.size,
        expectedHash: "", // whole-file hash arrives from the peer over the channel
      });
      acceptMetaRef.current = {
        filename: payload.filename,
        mimeType: payload.mimeType,
        finalKey,
        transferId,
      };
      const session = await createSession(transferId, mediaId);
      if (session === null) {
        return;
      }
      session.startReceiver({
        cache: {
          append: async (bytes) =>
            (await cache.appendChunk(bytes)).status === "ok"
              ? { status: "ok" as const }
              : { status: "sizeMismatch" as const },
          byteLength: async () => cache.byteLength(),
          verifyAndPromote: async () =>
            (await cache.verifyAndPromote()).status === "ok"
              ? { status: "ok" as const }
              : { status: "hashMismatch" as const },
          discard: async () => cache.discard(),
        },
        metadata: {
          transferId,
          mediaId,
          filename: payload.filename,
          mimeType: payload.mimeType,
          size: payload.size,
          totalChunks: payload.totalChunks,
        },
      });
    },
    [socket, createSession],
  );

  // Attach server→client event handlers for the whole transfer lifecycle.
  useEffect(() => {
    if (socket === null) {
      return;
    }
    const onStateRelay = (payload: MediaTransferStateBroadcast): void => {
      // Sender: the other partner requested the fixed media → start serving
      // that transfer session (keyed by their id relayed by the server).
      if (isSender && payload.fromRole === "receiver" && payload.state === "signaling" && payload.transferId !== undefined) {
        setView({ kind: "requesting" });
        transferIdRef.current = payload.transferId;
        void serve(movieDate.mediaId);
      }
    };
    const onAccepted = (payload: {
      transferId: string;
      mediaId: string;
      metadata: { filename: string; mimeType: string; size: number; totalChunks: number };
    }): void => {
      if (isReceiver && payload.mediaId === movieDate.mediaId) {
        transferIdRef.current = payload.transferId;
        setView({ kind: "transferring", progress: 0 });
        void acquire(payload.mediaId, payload.transferId, payload.metadata);
      }
    };
    const onSignal = (payload: WebRtcSignalRelay): void => {
      const session = sessionRef.current;
      if (session !== null) {
        session.receiveSignal(payload);
      } else {
        pendingSignalsRef.current.push(payload);
      }
    };
    socket.on("transfer:state", onStateRelay);
    socket.on("transfer:accepted", onAccepted);
    socket.on("webrtc:signal", onSignal);
    return () => {
      // Defensive: real sockets have `off`; test fakes may only expose `on`.
      socket.off?.("transfer:state", onStateRelay);
      socket.off?.("transfer:accepted", onAccepted);
      socket.off?.("webrtc:signal", onSignal);
      teardown();
    };
  }, [socket, isSender, isReceiver, movieDate.mediaId, movieDate.id, serve, acquire, teardown]);

  const start = useCallback(() => {
    if (socket === null || !isReceiver || !IS_NATIVE) {
      return;
    }
    teardown();
    const transferId = randomTransferId();
    transferIdRef.current = transferId;
    setView({ kind: "requesting" });
    socket.emit("transfer:request", {
      movieDateId: movieDate.id,
      mediaId: movieDate.mediaId,
      transferId,
    });
  }, [socket, isReceiver, movieDate.id, movieDate.mediaId, teardown]);

  const cancel = useCallback(() => {
    sessionRef.current?.cancel();
    setView({ kind: "cancelled" });
    teardown();
  }, [teardown]);

  return { view, start, cancel };
}