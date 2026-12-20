/**
 * COUPLE-023B/023C — WebRTC DataChannel transport for media acquisition.
 *
 * Connects the pure media-transfer state machine
 * ({@link MediaSender} / {@link MediaReceiver}) to `react-native-webrtc` and
 * the existing authorized Socket.IO Movie Date room. The server relays ONLY
 * signaling and transfer state; the ordered movie bytes move exclusively over
 * the peer DataChannel.
 *
 * Role wiring (matches the server coordinator):
 *  - Sender  = the partner who has the movie locally: hosts a DataChannel and
 *    streams the local file under backpressure, then announces the whole-file
 *    SHA-256.
 *  - Receiver = the partner who needs the movie: answers the offer and
 *    consumes chunks in strict order into the file-backed cache, then verifies
 *    hash + size and promotes to usable local media. Its authoritative
 *    metadata (size, totalChunks) is supplied from the server's
 *    `transfer:accepted` relay.
 *
 * COUPLE-023C hardening:
 *  - ICE servers (public STUN by default, TURN from env) are always passed
 *    to the peer connection — without them only host candidates gather and
 *    typical home-NAT ↔ home-NAT / CGNAT pairs can never connect.
 *  - ICE/connection state is observed and surfaced; a connection watchdog
 *    fails the attempt with a clear, retryable error instead of hanging
 *    silently at "requesting / 0%".
 *  - Signals that arrive early (offer before the receiver is armed, ICE
 *    before the remote description) are queued and replayed in order
 *    instead of being dropped or rejecting unhandled.
 *  - Sender pumping and receiver message handling are serialized, so
 *    re-entrant `bufferedamountlow`/`onopen` callbacks can never emit
 *    duplicate sequence numbers and concurrent chunk appends cannot race.
 *
 * This module imports native modules; its pure logic lives in
 * `mediaTransfer.ts` / `iceConfig.ts` and is unit-tested there. The wiring
 * itself is exercised against the node `react-native-webrtc` stub.
 */
import { RTCPeerConnection, RTCSessionDescription } from "react-native-webrtc";
import type {
  MediaTransferStateUpdate,
  WebRtcSignal,
  WebRtcSignalRelay,
} from "@couple-os/shared";
import type { MovieDateSocket } from "./realtime";
import { MediaSender, MediaReceiver, decodeWireMessage, encodeWireMessage } from "./mediaTransfer";
import type { TransferLog, MediaReader } from "./mediaTransfer";
import { webrtcIceServers } from "./config";
import {
  ConnectionWatchdog,
  CONNECTION_FAILED_MESSAGE,
  CONNECTION_TIMEOUT_MESSAGE,
  mapConnectionState,
  type IceServerConfig,
  type TransferConnectionState,
} from "./iceConfig";

/** Notifies the server of transfer-state changes for cross-device progress. */
export interface TransferServerReporter {
  emit: (update: MediaTransferStateUpdate) => void;
}

export interface MediaTransferUiEvents {
  onState: (log: TransferLog) => void;
  /** Coarse peer-connection state changes, for transfer UI feedback. */
  onConnectionState?: (state: TransferConnectionState) => void;
}

/** Metadata the receiver needs, sourced from the `transfer:accepted` relay. */
export interface ReceiverTransferMetadata {
  transferId: string;
  mediaId: string;
  filename: string;
  mimeType: string;
  size: number;
  totalChunks: number;
}

export interface MediaWebRtcTransferOptions {
  /** ICE servers; defaults to the env-configured list from `config.ts`. */
  iceServers?: IceServerConfig[];
  /** Connection budget before the attempt fails; see `iceConfig.ts`. */
  connectionTimeoutMs?: number;
}

/**
 * Structural shape of the (unexported) react-native-webrtc DataChannel we use.
 */
interface RTCDataChannelLike {
  bufferedAmount: number;
  bufferedAmountLowThreshold: number;
  readyState: string;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onbufferedamountlow: ((event: unknown) => void) | null;
  send(data: string): void;
  close(): void;
}

/** Structural view of the peer-connection event/state surface we consume. */
interface PeerConnectionLike {
  onicecandidate: ((event: { candidate: unknown }) => void) | null;
  ondatachannel: ((event: { channel?: unknown }) => void) | null;
  oniceconnectionstatechange: ((event: unknown) => void) | null;
  onconnectionstatechange: ((event: unknown) => void) | null;
  iceConnectionState?: string;
  connectionState?: string;
}

const HIGH_WATER = 2 * 1024 * 1024;

/**
 * A single live WebRTC media-transfer session, bound to one Movie Date socket.
 * Drop-in transport for the pure {@link MediaSender} / {@link MediaReceiver}.
 */
export class MediaWebRtcTransfer {
  private readonly pc: RTCPeerConnection;
  private channel: RTCDataChannelLike | null = null;
  private sender: MediaSender | null = null;
  private receiver: MediaReceiver | null = null;
  private closed = false;
  /** Terminal failure already reported; late events must not overwrite it. */
  private failed = false;
  private remoteDescriptionSet = false;
  /** Signals received before they could be applied, replayed in order. */
  private readonly pendingSignals: WebRtcSignalRelay[] = [];
  /** Serializes signal handling so offer/answer/ICE apply in arrival order. */
  private signalChain: Promise<void> = Promise.resolve();
  /** Serializes receiver DataChannel message handling (append ordering). */
  private dataChain: Promise<void> = Promise.resolve();
  private pumping = false;
  private pumpAgain = false;
  private senderFinished = false;
  private lastProgress = 0;
  private lastOffset = 0;
  private readonly watchdog: ConnectionWatchdog;
  private readonly events: {
    onState: (log: TransferLog) => void;
  };

  constructor(
    private readonly socket: MovieDateSocket,
    private readonly meta: { transferId: string; movieDateId: string; mediaId: string },
    private readonly serverReporter: TransferServerReporter | null,
    private readonly uiEvents: MediaTransferUiEvents,
    options: MediaWebRtcTransferOptions = {},
  ) {
    this.events = {
      onState: (log) => {
        this.lastProgress = log.progress;
        this.lastOffset = log.offset;
        uiEvents.onState(log);
        if (serverReporter !== null) {
          serverReporter.emit({
            movieDateId: this.meta.movieDateId,
            transferId: this.meta.transferId,
            state: log.state,
            progress: log.progress,
            offset: log.offset,
            ...(log.reason !== undefined ? { reason: log.reason.slice(0, 200) } : {}),
          });
        }
      },
    };
    this.watchdog = new ConnectionWatchdog({
      timeoutMs: options.connectionTimeoutMs,
      onTimeout: () => {
        this.failConnection(CONNECTION_TIMEOUT_MESSAGE);
      },
    });
    this.pc = new RTCPeerConnection({
      iceServers: options.iceServers ?? webrtcIceServers,
    } as ConstructorParameters<typeof RTCPeerConnection>[0]);
    const pc = this.pc as unknown as PeerConnectionLike;
    pc.onicecandidate = (event) => {
      const candidate = event.candidate as
        | { candidate?: string; sdpMid?: string }
        | null
        | undefined;
      if (candidate && candidate.candidate) {
        this.emitSignal({
          type: "ice",
          candidate: candidate.candidate,
          candidateMid: candidate.sdpMid,
        });
      }
    };
    const onConnectionState = (): void => {
      const state = mapConnectionState(pc.connectionState ?? pc.iceConnectionState);
      if (state === "disconnected" && !this.closed && !this.failed) {
        // Mid-transfer disconnect: give ICE a fresh budget to recover,
        // then fail honestly instead of stalling forever.
        this.watchdog.arm();
      } else {
        this.watchdog.notifyState(state);
      }
      this.uiEvents.onConnectionState?.(state);
      if (state === "failed") {
        this.failConnection(CONNECTION_FAILED_MESSAGE);
      }
    };
    pc.oniceconnectionstatechange = onConnectionState;
    pc.onconnectionstatechange = onConnectionState;
    // Signaling delivery is owned by the orchestrator (which buffers signals
    // that arrive before the session exists) via {@link receiveSignal}.
    // On the receiver path the DataChannel is created by the PEER (sender); we
    // adopt it here and bind message handling to the pure receiver state machine.
    pc.ondatachannel = (event) => {
      const channel = event.channel as RTCDataChannelLike | undefined;
      if (channel !== undefined) {
        this.channel = channel;
        this.bindChannel(channel);
      }
    };
  }

  /**
   * Delivers a relayed WebRTC signal from the counterpart partner. Called by
   * the orchestrator for every `webrtc:signal` relay event; safe to invoke
   * before/after the peer connection is fully established — early signals
   * are queued and replayed once they can be applied, never dropped.
   */
  receiveSignal(payload: WebRtcSignalRelay): void {
    this.signalChain = this.signalChain
      .then(() => this.handleRelay(payload))
      .catch(() => {
        // A single malformed/unapplicable signal must not poison the chain
        // or surface as an unhandled rejection; connection failure (if the
        // attempt is truly doomed) is reported via ICE state / watchdog.
      });
  }

  /** Release the peer connection resources. Socket listeners are owned by the
   *  orchestrator via {@link receiveSignal}. */
  teardown(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.watchdog.dispose();
    this.channel?.close();
    this.pc.close();
  }

  /** Host the transfer as the sender (partner with the movie) given a file reader. */
  async startSender(input: { reader: MediaReader }): Promise<void> {
    this.sender = new MediaSender(input.reader, this.events, {
      transferId: this.meta.transferId,
      mediaId: this.meta.mediaId,
    });
    this.watchdog.arm();
    this.uiEvents.onConnectionState?.("checking");
    const prepared = await this.sender.prepare();
    if (!prepared.ok) {
      this.watchdog.dispose();
      this.events.onState({ state: "failed", progress: 0, offset: 0, reason: prepared.reason });
      return;
    }
    this.channel = this.pc.createDataChannel("media", {
      ordered: true,
    }) as unknown as RTCDataChannelLike;
    this.bindChannel(this.channel);
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    this.emitSignal({ type: "offer", sdp: (offer as { sdp?: string }).sdp ?? "" });
    this.flushPendingSignals();
  }

  /** Start as the receiver (partner who needs the movie) with metadata from `transfer:accepted`. */
  startReceiver(input: {
    cache: {
      append: (bytes: Uint8Array) => Promise<{ status: "ok" | "sizeMismatch" }>;
      byteLength: () => Promise<number>;
      verifyAndPromote: () => Promise<{ status: "ok" | string }>;
      discard: () => Promise<void>;
    };
    metadata: ReceiverTransferMetadata;
  }): void {
    this.receiver = new MediaReceiver(this.events, input.cache);
    this.receiver.importMetadata({
      transferId: input.metadata.transferId,
      mediaId: input.metadata.mediaId,
      totalChunks: input.metadata.totalChunks,
      expectedSize: input.metadata.size,
      expectedHash: "", // the peer announces the whole-file hash over the channel
    });
    this.watchdog.arm();
    this.uiEvents.onConnectionState?.("checking");
    // An offer may have arrived before the receiver was armed; replay it now.
    this.flushPendingSignals();
  }

  /**
   * Terminal connection failure: report once (with the progress reached so
   * the UI does not snap back to 0%) and release the peer connection. The
   * orchestrator keeps the failed view so the user can retry.
   */
  private failConnection(reason: string): void {
    if (this.closed || this.failed) {
      return;
    }
    this.failed = true;
    this.watchdog.dispose();
    this.uiEvents.onConnectionState?.("failed");
    this.events.onState({
      state: "failed",
      progress: this.lastProgress,
      offset: this.lastOffset,
      reason,
      connectionState: "failed",
    });
    this.channel?.close();
    this.pc.close();
  }

  private flushPendingSignals(): void {
    if (this.pendingSignals.length === 0) {
      return;
    }
    const queued = this.pendingSignals.splice(0, this.pendingSignals.length);
    for (const payload of queued) {
      this.receiveSignal(payload);
    }
  }

  private async handleRelay(payload: WebRtcSignalRelay): Promise<void> {
    if (this.closed || this.failed) {
      return;
    }
    const signal = payload.signal;
    if (signal.type === "ice") {
      if (!signal.candidate) {
        return;
      }
      if (!this.remoteDescriptionSet) {
        // ICE that beats the offer/answer cannot be applied yet; queue it
        // instead of letting addIceCandidate reject unhandled.
        this.pendingSignals.push(payload);
        return;
      }
      await this.pc.addIceCandidate({
        candidate: signal.candidate,
        sdpMLineIndex: 0,
        sdpMid: signal.candidateMid,
      } as Parameters<RTCPeerConnection["addIceCandidate"]>[0]);
      return;
    }
    if (signal.sdp === undefined) {
      return;
    }
    if (signal.type === "offer") {
      if (this.receiver === null) {
        // Offer-before-receiver race: the sender offered before this side
        // processed `transfer:accepted`. Queue, do not drop — dropping it
        // deadlocked the transfer permanently.
        this.pendingSignals.push(payload);
        return;
      }
      await this.pc.setRemoteDescription(
        new RTCSessionDescription({ type: "offer", sdp: signal.sdp }),
      );
      this.remoteDescriptionSet = true;
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      this.emitSignal({ type: "answer", sdp: (answer as { sdp?: string }).sdp ?? "" });
      this.flushPendingSignals();
    } else if (signal.type === "answer") {
      if (this.sender === null) {
        this.pendingSignals.push(payload);
        return;
      }
      await this.pc.setRemoteDescription(
        new RTCSessionDescription({ type: "answer", sdp: signal.sdp }),
      );
      this.remoteDescriptionSet = true;
      this.flushPendingSignals();
    }
  }

  private emitSignal(signal: {
    type: "offer" | "answer" | "ice";
    sdp?: string;
    candidate?: string;
    candidateMid?: string;
  }): void {
    this.socket.emit("webrtc:signal", {
      movieDateId: this.meta.movieDateId,
      transferId: this.meta.transferId,
      ...signal,
    } as WebRtcSignal);
  }

  private bindChannel(channel: RTCDataChannelLike): void {
    channel.bufferedAmountLowThreshold = HIGH_WATER;
    channel.onopen = () => {
      // An open DataChannel is proof of connectivity; stop the watchdog.
      this.watchdog.notifyState("connected");
      this.uiEvents.onConnectionState?.("connected");
      void this.pumpSender(channel);
    };
    channel.onbufferedamountlow = () => {
      void this.pumpSender(channel);
    };
    channel.onmessage = (event) => {
      if (typeof event.data === "string") {
        const data = event.data;
        // Serialize: chunk appends must land in strict order even when the
        // file adapter's append is genuinely asynchronous.
        this.dataChain = this.dataChain
          .then(() => this.handleData(data))
          .catch(() => {
            // handleData reports failures through onState; never let one
            // message poison the queue for the rest.
          });
      }
    };
    channel.onclose = () => {
      if (!this.closed && !this.failed && this.receiver !== null) {
        this.events.onState({
          state: "failed",
          progress: this.lastProgress,
          offset: this.lastOffset,
          reason: CONNECTION_FAILED_MESSAGE,
        });
      }
    };
    channel.onerror = () => {
      if (!this.closed && !this.failed) {
        this.events.onState({
          state: "failed",
          progress: this.lastProgress,
          offset: this.lastOffset,
          reason: CONNECTION_FAILED_MESSAGE,
        });
      }
    };
  }

  /**
   * Sends chunks while the DataChannel buffer has headroom. Serialized:
   * concurrent `onopen`/`onbufferedamountlow` invocations collapse into a
   * single pump loop (with one re-run if headroom opened mid-pump), so the
   * sender can never emit duplicate sequence numbers — which the receiver
   * would treat as a protocol violation and abort the whole transfer.
   */
  private async pumpSender(channel: RTCDataChannelLike): Promise<void> {
    if (this.pumping) {
      this.pumpAgain = true;
      return;
    }
    this.pumping = true;
    try {
      do {
        this.pumpAgain = false;
        await this.pumpOnce(channel);
      } while (this.pumpAgain && !this.closed && !this.senderFinished);
    } finally {
      this.pumping = false;
    }
  }

  private async pumpOnce(channel: RTCDataChannelLike): Promise<void> {
    if (this.sender === null || channel.readyState !== "open" || this.senderFinished) {
      return;
    }
    const lowWater = channel.bufferedAmountLowThreshold || HIGH_WATER;
    while (
      !this.closed &&
      !this.failed &&
      channel.readyState === "open" &&
      channel.bufferedAmount < lowWater
    ) {
      const chunk = await this.sender.nextChunk();
      if (chunk === null) {
        this.senderFinished = true;
        const { hash } = this.sender.finishHash();
        channel.send(
          encodeWireMessage({
            kind: "hash",
            transferId: this.meta.transferId,
            mediaId: this.meta.mediaId,
            algorithm: "sha-256",
            hash,
          }),
        );
        channel.send(encodeWireMessage({ kind: "complete", transferId: this.meta.transferId }));
        return;
      }
      channel.send(encodeWireMessage({ kind: "chunk", chunk }));
    }
  }

  /** Consumes incoming DataChannel data on the receiver path. */
  private async handleData(data: string): Promise<void> {
    if (this.receiver === null) {
      return;
    }
    let message;
    try {
      message = decodeWireMessage(data);
    } catch {
      this.events.onState({ state: "failed", progress: this.lastProgress, offset: this.lastOffset });
      await this.receiver.cancel();
      return;
    }
    switch (message.kind) {
      case "chunk": {
        const accepted = await this.receiver.acceptChunk(message.chunk);
        if (!accepted.ok) {
          this.events.onState({
            state: "failed",
            progress: this.lastProgress,
            offset: this.lastOffset,
          });
          await this.receiver.cancel();
        }
        break;
      }
      case "hash":
        this.receiver.setPeerHash(message.hash);
        break;
      case "complete": {
        const outcome = await this.receiver.finish();
        if (outcome.status !== "ok") {
          this.events.onState({
            state: "failed",
            progress: this.lastProgress,
            offset: this.lastOffset,
          });
        }
        break;
      }
      case "cancel":
        this.events.onState({ state: "cancelled", progress: 0, offset: 0 });
        await this.receiver.cancel();
        break;
    }
  }

  /** Signals cancellation to the peer. */
  cancel(): void {
    this.watchdog.dispose();
    try {
      this.channel?.send(
        encodeWireMessage({ kind: "cancel", transferId: this.meta.transferId }),
      );
    } catch {
      // Channel may already be closed; cancellation is still reported.
    }
    this.events.onState({ state: "cancelled", progress: 0, offset: 0 });
    void this.receiver?.cancel();
  }
}
