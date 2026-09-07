/**
 * Node-safe stand-in for `react-native-webrtc`, used ONLY by the Vitest suite
 * through a resolver alias in `vitest.probe.config.ts`. The real package ships
 * native sources that a node test runner cannot load. The Metro app bundle
 * never sees this file.
 *
 * The WebRTC transfer logic is deliberately isolated behind the pure
 * {@code MediaSender} / {@code MediaReceiver} core (mediaTransfer.ts), which
 * is unit-tested with an in-memory transport; this stub exists only so modules
 * importing react-native-webrtc transitively can still load under node.
 */

export class RTCSessionDescription {
  type: string;
  sdp: string;
  constructor(input: { type: string; sdp?: string }) {
    this.type = input.type;
    this.sdp = input.sdp ?? "";
  }
}

export class RTCPeerConnection {
  onicecandidate: ((event: { candidate: unknown | null }) => void) | null = null;
  createDataChannel = (): RTCDataChannel => new RTCDataChannel();
  createOffer = async (): Promise<RTCSessionDescription> => new RTCSessionDescription({ type: "offer" });
  createAnswer = async (): Promise<RTCSessionDescription> => new RTCSessionDescription({ type: "answer" });
  setLocalDescription = async (): Promise<void> => {};
  setRemoteDescription = async (): Promise<void> => {};
  addIceCandidate = async (): Promise<void> => {};
  close = noop;
}

export class RTCDataChannel {
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onbufferedamountlow: (() => void) | null = null;
  bufferedAmount = 0;
  bufferedAmountLowThreshold = 0;
  readyState = "closed";
  send = noop;
  close = noop;
}

function noop(): void {}