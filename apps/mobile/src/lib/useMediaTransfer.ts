/**
 * COUPLE-023B/023C — in-app WebRTC media-transfer orchestration for a Movie Date.
 *
 * Bridges the server-coordinated transfer lifecycle (request/accept/state/
 * signaling events) to the native {@link MediaWebRtcTransfer} transport and
 * the file-backed {@link MediaCache}, so the partner without the fixed movie
 * can "Get movie" → download → verify → become ready, and the partner with
 * the movie serves it without ever duplicating it. Either partner may be
 * sender or receiver; the role is derived from current local possession on
 * every render (fixing/picking/receiving the movie in-session immediately
 * makes this device able to serve).
 *
 * COUPLE-023C stability contract: socket listeners are attached once per
 * socket and read the latest inputs through refs. Ordinary re-renders —
 * including the per-chunk progress updates a transfer itself produces —
 * must never detach listeners or tear down the peer connection. The
 * previous implementation depended on objects recreated every render and
 * called `teardown()` from the effect cleanup, so a progress re-render
 * could close the peer connection mid-transfer.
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
import {
  createExpoMediaFileAdapter,
  localSourceForPromotedMedia,
  fileMediaReader,
  promotedMediaKey,
} from "./mediaFileSystemExpo";
import type { MediaWebRtcTransfer } from "./mediaWebRtc";
import type { TransferLog } from "./mediaTransfer";
import {
  CONNECTION_TIMEOUT_MESSAGE,
  CONNECTION_TIMEOUT_MS,
  type TransferConnectionState,
} from "./iceConfig";
import { MediaCache } from "./mediaCache";
import type { LocalMediaSource } from "./localMedia";
import { Paths } from "expo-file-system";

export type MediaTransferRole = "sender" | "receiver";

/**
 * Transfer lifecycle as rendered by the readiness screen. Both roles get
 * feedback (COUPLE-023C: the sender previously saw nothing while serving),
 * and connection state is surfaced so "connecting" is distinguishable from
 * a silent hang.
 */
export type MediaTransferViewState =
  | { kind: "idle" }
  | { kind: "requesting"; role: MediaTransferRole; connectionState?: TransferConnectionState }
  | {
      kind: "transferring";
      role: MediaTransferRole;
      progress: number;
      connectionState?: TransferConnectionState;
    }
  | { kind: "ready"; source: LocalMediaSource }
  | { kind: "failed"; role?: MediaTransferRole; reason?: string }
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
  const [view, setView] = useState<MediaTransferViewState>({ kind: "idle" });
  const sessionRef = useRef<MediaWebRtcTransfer | null>(null);
  const transferIdRef = useRef<string | null>(null);
  /** Role of the live session, for progress/feedback attribution. */
  const roleRef = useRef<MediaTransferRole | null>(null);
  const acceptMetaRef = useRef<{
    filename: string;
    mimeType: string;
    finalKey: string;
    transferId: string;
  } | null>(null);
  const pendingSignalsRef = useRef<WebRtcSignalRelay[]>([]);
  /**
   * Budget for the pre-accept "requesting" phase: if the partner never
   * accepts (offline / no longer has the file), fail with a clear error
   * instead of hanging at requesting forever. The peer-connection watchdog
   * in mediaWebRtc covers the post-accept connection phase.
   */
  const requestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /**
   * Latest inputs, read by stable handlers. This is the core of the
   * COUPLE-023C stability fix: handlers/effects never depend on per-render
   * object identities, so re-renders cannot tear the transfer down.
   */
  const inputRef = useRef(input);
  inputRef.current = input;

  const clearRequestTimer = useCallback(() => {
    if (requestTimerRef.current !== null) {
      clearTimeout(requestTimerRef.current);
      requestTimerRef.current = null;
    }
  }, []);

  const teardown = useCallback(() => {
    clearRequestTimer();
    sessionRef.current?.teardown();
    sessionRef.current = null;
    transferIdRef.current = null;
    roleRef.current = null;
    acceptMetaRef.current = null;
    pendingSignalsRef.current = [];
  }, [clearRequestTimer]);

  /** Reflects a pure-core TransferLog into the UI, resolving promoted media. */
  const onState = useCallback(async (log: TransferLog) => {
    const role = roleRef.current ?? "receiver";
    if (log.state === "transferring" || log.state === "failed" || log.state === "cancelled" || log.state === "ready") {
      clearRequestTimer();
    }
    if (log.state === "transferring" || log.state === "connecting" || log.state === "signaling") {
      setView((previous) => ({
        kind: "transferring",
        role,
        progress: log.progress,
        connectionState:
          (log.connectionState as TransferConnectionState | undefined) ??
          (previous.kind === "transferring" || previous.kind === "requesting"
            ? previous.connectionState
            : undefined),
      }));
    } else if (log.state === "failed") {
      setView({ kind: "failed", role, reason: log.reason });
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
          // Retain the transferred source: the caller keeps it as the
          // watch-player source through readiness/start (COUPLE-023C).
          setView({ kind: "ready", source: promoted.source });
          inputRef.current.onVerified?.(promoted.source);
        } else {
          setView({ kind: "failed", role, reason: promoted.reason });
        }
      } else if (role === "sender") {
        setView({ kind: "idle" });
      }
    }
  }, [clearRequestTimer]);

  const onConnectionState = useCallback((state: TransferConnectionState) => {
    setView((previous) => {
      if (previous.kind === "requesting" || previous.kind === "transferring") {
        return { ...previous, connectionState: state };
      }
      return previous;
    });
  }, []);

  /** Creates/updates the live session that owns signaling for this transfer. */
  const createSession = useCallback(
    async (transferId: string, mediaId: string): Promise<MediaWebRtcTransfer | null> => {
      const { socket, movieDate } = inputRef.current;
      if (socket === null || !IS_NATIVE) {
        return null;
      }
      const { MediaWebRtcTransfer } = await import("./mediaWebRtc");
      const session = new MediaWebRtcTransfer(
        socket,
        { transferId, movieDateId: movieDate.id, mediaId },
        { emit: (update) => socket.emit("transfer:state", update) },
        { onState, onConnectionState },
      );
      sessionRef.current = session;
      for (const sig of pendingSignalsRef.current) {
        session.receiveSignal(sig);
      }
      pendingSignalsRef.current = [];
      return session;
    },
    [onState, onConnectionState],
  );

  // Sender (has local movie) path: serve the fixed local file.
  const serve = useCallback(
    async (transferId: string, mediaId: string) => {
      const { socket, movieDate, resolveLocalUri } = inputRef.current;
      if (socket === null || movieDate.mediaSource === null || resolveLocalUri === undefined) {
        setView({
          kind: "failed",
          role: "sender",
          reason:
            "This device no longer has the movie file to send. Pick the movie again on this device, then ask your partner to retry.",
        });
        return;
      }
      const mediaSource = movieDate.mediaSource;
      const resolved = await resolveLocalUri();
      if (!resolved.ok) {
        setView({ kind: "failed", role: "sender", reason: resolved.reason });
        return;
      }
      const opener = fileMediaReader({ uri: resolved.uri });
      if (!opener.ok) {
        setView({ kind: "failed", role: "sender", reason: opener.reason });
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
    [createSession],
  );

  // Receiver (needs local movie) path: acquire the fixed media.
  const acquire = useCallback(
    async (
      mediaId: string,
      transferId: string,
      payload: {
        filename: string;
        mimeType: string;
        size: number;
        totalChunks: number;
      },
    ) => {
      const { socket, movieDate } = inputRef.current;
      if (socket === null || movieDate.mediaSource === null) {
        return;
      }
      const fs = createExpoMediaFileAdapter();
      const finalKey = promotedMediaKey(mediaId);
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
    [createSession],
  );

  // Attach server→client event handlers once per socket. Dependencies are
  // deliberately ONLY the socket identity: role/media/resolver changes are
  // read through inputRef, so progress-driven re-renders (which recreate
  // the input object every render) can never detach listeners or tear down
  // the live peer connection. Teardown happens only when the socket itself
  // is replaced or the component unmounts.
  const socket = input.socket;
  useEffect(() => {
    if (socket === null) {
      return;
    }
    const onStateRelay = (payload: MediaTransferStateBroadcast): void => {
      const current = inputRef.current;
      // Sender terminal feedback: the receiver's ready/failed/cancelled
      // relay ends the sender's "sending" view (the sender core itself
      // never emits ready — completion is receiver-verified).
      if (
        roleRef.current === "sender" &&
        payload.fromRole === "receiver" &&
        payload.movieDateId === current.movieDate.id &&
        (payload.state === "ready" || payload.state === "failed" || payload.state === "cancelled")
      ) {
        setView(
          payload.state === "ready"
            ? { kind: "idle" }
            : payload.state === "cancelled"
              ? { kind: "cancelled" }
              : { kind: "failed", role: "sender", reason: payload.reason },
        );
        teardown();
        return;
      }
      // Sender: the other partner requested the fixed media → start serving
      // that transfer session (keyed by their id relayed by the server).
      // Role is read live, so a partner who fixed/picked the movie earlier
      // in this same session can serve immediately.
      if (
        current.isSender &&
        payload.fromRole === "receiver" &&
        payload.state === "signaling" &&
        payload.transferId !== undefined &&
        payload.movieDateId === current.movieDate.id
      ) {
        if (transferIdRef.current === payload.transferId && sessionRef.current !== null) {
          return; // already serving this session; duplicate relay
        }
        transferIdRef.current = payload.transferId;
        roleRef.current = "sender";
        setView({ kind: "requesting", role: "sender", connectionState: "checking" });
        void serve(payload.transferId, current.movieDate.mediaId);
      }
    };
    const onAccepted = (payload: {
      transferId: string;
      mediaId: string;
      metadata: { filename: string; mimeType: string; size: number; totalChunks: number };
    }): void => {
      const current = inputRef.current;
      if (current.isReceiver && payload.mediaId === current.movieDate.mediaId) {
        clearRequestTimer();
        if (transferIdRef.current === payload.transferId && sessionRef.current !== null) {
          return; // duplicate accept for the live session
        }
        transferIdRef.current = payload.transferId;
        roleRef.current = "receiver";
        setView({
          kind: "transferring",
          role: "receiver",
          progress: 0,
          connectionState: "checking",
        });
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
  }, [socket, serve, acquire, teardown, clearRequestTimer]);

  const start = useCallback(() => {
    const current = inputRef.current;
    if (current.socket === null || !current.isReceiver || !IS_NATIVE) {
      return;
    }
    teardown();
    const transferId = randomTransferId();
    transferIdRef.current = transferId;
    roleRef.current = "receiver";
    setView({ kind: "requesting", role: "receiver", connectionState: "checking" });
    requestTimerRef.current = setTimeout(() => {
      requestTimerRef.current = null;
      setView({ kind: "failed", role: "receiver", reason: CONNECTION_TIMEOUT_MESSAGE });
      teardown();
    }, CONNECTION_TIMEOUT_MS);
    current.socket.emit("transfer:request", {
      movieDateId: current.movieDate.id,
      mediaId: current.movieDate.mediaId,
      transferId,
    });
  }, [teardown]);

  const cancel = useCallback(() => {
    sessionRef.current?.cancel();
    setView({ kind: "cancelled" });
    teardown();
  }, [teardown]);

  return { view, start, cancel };
}
