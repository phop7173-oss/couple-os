/**
 * Node-safe stand-in for `react-native-webrtc`, used ONLY by the Vitest suite
 * through a resolver alias in `vitest.probe.config.ts`. The real package ships
 * native sources that a node test runner cannot load. The Metro app bundle
 * never sees this file.
 *
 * The WebRTC transfer logic is deliberately isolated behind the pure
 * {@code MediaSender} / {@code MediaReceiver} core (mediaTransfer.ts), which
 * is unit-tested with an in-memory transport. Since COUPLE-023C the stub also
 * records construction config, signaling calls and DataChannel traffic so
 * the native adapter wiring itself (ICE servers, early-signal queueing,
 * serialized pumping, connection watchdog) is regression-tested instead of
 * exempted — that exemption is how the no-STUN/TURN defect shipped green.
 */

export class RTCSessionDescription {
  type: string;
  sdp: string;
  constructor(input: { type: string; sdp?: string }) {
    this.type = input.type;
    this.sdp = input.sdp ?? "";
  }
}

export class RTCDataChannel {
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: unknown) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  onbufferedamountlow: ((event: unknown) => void) | null = null;
  bufferedAmount = 0;
  bufferedAmountLowThreshold = 0;
  readyState = "closed";
  /** Every payload handed to `send`, in order (test inspection). */
  sent: string[] = [];
  closed = false;
  send = (data: string): void => {
    this.sent.push(data);
  };
  close = (): void => {
    this.closed = true;
    this.readyState = "closed";
  };
  /** Test helper: transitions to open and fires `onopen` like the native layer. */
  _open(): void {
    this.readyState = "open";
    this.onopen?.({});
  }
}

export class RTCPeerConnection {
  /** Every constructed peer connection, in order (test inspection). */
  static created: RTCPeerConnection[] = [];

  onicecandidate: ((event: { candidate: unknown | null }) => void) | null = null;
  ondatachannel: ((event: { channel?: unknown }) => void) | null = null;
  oniceconnectionstatechange: ((event: unknown) => void) | null = null;
  onconnectionstatechange: ((event: unknown) => void) | null = null;
  iceConnectionState = "new";
  connectionState = "new";
  /** The exact config object passed to the constructor (test inspection). */
  readonly config: unknown;
  /** DataChannels created via `createDataChannel` (test inspection). */
  channels: RTCDataChannel[] = [];
  remoteDescriptions: RTCSessionDescription[] = [];
  localDescriptions: RTCSessionDescription[] = [];
  iceCandidates: unknown[] = [];
  closed = false;

  constructor(config?: unknown) {
    this.config = config;
    RTCPeerConnection.created.push(this);
  }

  createDataChannel = (): RTCDataChannel => {
    const channel = new RTCDataChannel();
    this.channels.push(channel);
    return channel;
  };
  createOffer = async (): Promise<RTCSessionDescription> =>
    new RTCSessionDescription({ type: "offer", sdp: "stub-offer-sdp" });
  createAnswer = async (): Promise<RTCSessionDescription> =>
    new RTCSessionDescription({ type: "answer", sdp: "stub-answer-sdp" });
  setLocalDescription = async (description: RTCSessionDescription): Promise<void> => {
    this.localDescriptions.push(description);
  };
  setRemoteDescription = async (description: RTCSessionDescription): Promise<void> => {
    this.remoteDescriptions.push(description);
  };
  addIceCandidate = async (candidate: unknown): Promise<void> => {
    this.iceCandidates.push(candidate);
  };
  close = (): void => {
    this.closed = true;
    this.connectionState = "closed";
    this.iceConnectionState = "closed";
  };

  /** Test helper: sets connection states and fires both change handlers. */
  _setConnectionState(state: string): void {
    this.connectionState = state;
    this.iceConnectionState = state;
    this.onconnectionstatechange?.({});
    this.oniceconnectionstatechange?.({});
  }
}
