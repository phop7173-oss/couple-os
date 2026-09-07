/**
 * COUPLE-023B — WebRTC DataChannel transport for media acquisition.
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
 * This module imports native modules and is therefore NOT exercised by the
 * node probe suite; its logic is delegated to the pure, unit-tested core.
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

/** Notifies the server of transfer-state changes for cross-device progress. */
export interface TransferServerReporter {
  emit: (update: MediaTransferStateUpdate) => void;
}

export interface MediaTransferUiEvents {
  onState: (log: TransferLog) => void;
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
  private readonly events: {
    onState: (log: TransferLog) => void;
  };

  constructor(
    private readonly socket: MovieDateSocket,
    private readonly meta: { transferId: string; movieDateId: string; mediaId: string },
    private readonly serverReporter: TransferServerReporter | null,
    uiEvents: MediaTransferUiEvents,
  ) {
    this.events = {
      onState: (log) => {
        uiEvents.onState(log);
        if (serverReporter !== null) {
          serverReporter.emit({
            movieDateId: this.meta.movieDateId,
            transferId: this.meta.transferId,
            state: log.state,
            progress: log.progress,
            offset: log.offset,
          });
        }
      },
    };
    this.pc = new RTCPeerConnection();
    const setIce = (cb: (event: { candidate?: unknown }) => void): void => {
      // The native event shape offers `.candidate`; cast through the accessor.
      (this.pc as unknown as { onicecandidate: (e: { candidate: unknown }) => void }).onicecandidate = cb;
    };
    setIce((event) => {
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
    });
    // Signaling delivery is owned by the orchestrator (which buffers signals
    // that arrive before the receiver is set up) via {@link receiveSignal}.
    // On the receiver path the DataChannel is created by the PEER (sender); we
    // adopt it here and bind message handling to the pure receiver state machine.
    (this.pc as unknown as { ondatachannel: (e: { channel?: unknown }) => void }).ondatachannel = (event) => {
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
   * before/after the peer connection is fully established.
   */
  receiveSignal(payload: WebRtcSignalRelay): void {
    void this.handleRelay(payload);
  }

  /** Release the peer connection resources. Socket listeners are owned by the
   *  orchestrator via {@link receiveSignal}. */
  teardown(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.channel?.close();
    this.pc.close();
  }

  /** Host the transfer as the sender (partner with the movie) given a file reader. */
  async startSender(input: { reader: MediaReader }): Promise<void> {
    this.sender = new MediaSender(input.reader, this.events, {
      transferId: this.meta.transferId,
      mediaId: this.meta.mediaId,
    });
    const prepared = await this.sender.prepare();
    if (!prepared.ok) {
      this.events.onState({ state: "failed", progress: 0, offset: 0 });
      return;
    }
    this.channel = this.pc.createDataChannel("media", {
      ordered: true,
    }) as unknown as RTCDataChannelLike;
    this.bindChannel(this.channel);
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    this.emitSignal({ type: "offer", sdp: (offer as { sdp?: string }).sdp ?? "" });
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
  }

  private async handleRelay(payload: WebRtcSignalRelay): Promise<void> {
    if (this.closed) {
      return;
    }
    const signal = payload.signal;
    if (signal.type === "ice" && signal.candidate) {
      await this.pc.addIceCandidate({
        candidate: signal.candidate,
        sdpMLineIndex: 0,
        sdpMid: signal.candidateMid,
      });
      return;
    }
    if (signal.sdp === undefined) {
      return;
    }
    if (signal.type === "offer" && this.receiver !== null) {
      await this.pc.setRemoteDescription(
        new RTCSessionDescription({ type: "offer", sdp: signal.sdp }),
      );
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      this.emitSignal({ type: "answer", sdp: (answer as { sdp?: string }).sdp ?? "" });
    } else if (signal.type === "answer" && this.sender !== null) {
      await this.pc.setRemoteDescription(
        new RTCSessionDescription({ type: "answer", sdp: signal.sdp }),
      );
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
      void this.pumpSender(channel);
    };
    channel.onbufferedamountlow = () => {
      void this.pumpSender(channel);
    };
    channel.onmessage = (event) => {
      if (typeof event.data === "string") {
        void this.handleData(event.data);
      }
    };
    channel.onclose = () => {
      if (!this.closed && this.receiver !== null) {
        this.events.onState({ state: "failed", progress: 0, offset: 0 });
      }
    };
    channel.onerror = () => {
      if (!this.closed) {
        this.events.onState({ state: "failed", progress: 0, offset: 0 });
      }
    };
  }

  /** Sends chunks while the DataChannel buffer has headroom. */
  private async pumpSender(channel: RTCDataChannelLike): Promise<void> {
    if (this.sender === null || channel.readyState !== "open") {
      return;
    }
    const lowWater = channel.bufferedAmountLowThreshold || HIGH_WATER;
    while (
      !this.closed &&
      channel.readyState === "open" &&
      channel.bufferedAmount < lowWater
    ) {
      const chunk = await this.sender.nextChunk();
      if (chunk === null) {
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
      this.events.onState({ state: "failed", progress: 0, offset: 0 });
      await this.receiver.cancel();
      return;
    }
    switch (message.kind) {
      case "chunk": {
        const accepted = await this.receiver.acceptChunk(message.chunk);
        if (!accepted.ok) {
          this.events.onState({ state: "failed", progress: 0, offset: 0 });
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
          this.events.onState({ state: "failed", progress: 0, offset: 0 });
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
    this.channel?.send(
      encodeWireMessage({ kind: "cancel", transferId: this.meta.transferId }),
    );
    this.events.onState({ state: "cancelled", progress: 0, offset: 0 });
    void this.receiver?.cancel();
  }
}