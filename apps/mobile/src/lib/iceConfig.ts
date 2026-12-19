/**
 * COUPLE-023C — WebRTC ICE configuration + connection-watchdog logic.
 *
 * Pure module (no native imports) so the ICE-server builder and the
 * connection-timeout state machine are unit-tested in the node suite; the
 * native adapter (`mediaWebRtc.ts`) only wires them to
 * `react-native-webrtc`.
 *
 * Why this exists: `new RTCPeerConnection()` with no `iceServers` only
 * gathers host candidates, which cannot traverse the home-NAT ↔ home-NAT /
 * CGNAT pairs that are the actual long-distance case. A public STUN server
 * is therefore the default, and TURN (required for symmetric NAT / CGNAT
 * pairs where STUN alone cannot establish a path) is configurable purely
 * through environment variables — credentials are never committed.
 */

/** One ICE server entry, in the shape `RTCPeerConnection` accepts. */
export interface IceServerConfig {
  urls: string[];
  username?: string;
  credential?: string;
}

/**
 * Environment variables that configure ICE. `EXPO_PUBLIC_*` values are
 * inlined by Expo at build time (see `config.ts`, which references each
 * variable literally so the inlining happens); this module receives them as
 * a plain record so it stays pure and testable.
 */
export interface IceEnv {
  /** Comma-separated STUN URLs. Overrides the public default when set. */
  EXPO_PUBLIC_WEBRTC_STUN_URLS?: string;
  /** Comma-separated TURN URLs (e.g. `turn:turn.example.com:3478`). */
  EXPO_PUBLIC_WEBRTC_TURN_URLS?: string;
  /** TURN username. Required (with credential) for TURN to be used. */
  EXPO_PUBLIC_WEBRTC_TURN_USERNAME?: string;
  /** TURN credential. Required (with username) for TURN to be used. */
  EXPO_PUBLIC_WEBRTC_TURN_CREDENTIAL?: string;
}

/**
 * Public STUN used when no STUN URLs are configured. STUN only helps peers
 * discover their public (server-reflexive) addresses; it carries no media
 * and needs no credentials. It is NOT sufficient for symmetric-NAT/CGNAT
 * pairs — those need a TURN relay configured via the env vars above.
 */
export const DEFAULT_STUN_URLS: readonly string[] = [
  "stun:stun.l.google.com:19302",
  "stun:stun1.l.google.com:19302",
];

function parseUrlList(raw: string | undefined): string[] {
  if (raw === undefined) {
    return [];
  }
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

/**
 * Builds the `iceServers` list for a peer connection from the environment.
 *
 * - STUN: configured URLs win; otherwise the public default is used, so a
 *   connection attempt always has a chance to traverse ordinary NAT.
 * - TURN: included only when URLs *and* username *and* credential are all
 *   present. A partial TURN configuration is ignored rather than handed to
 *   the peer connection half-configured (which would fail opaquely); the
 *   `.env.example` documents that all three are required together.
 * - Malformed entries (not starting with `stun:`/`stuns:`/`turn:`/`turns:`)
 *   are dropped so a typo cannot crash `RTCPeerConnection` construction.
 */
export function buildIceServers(env: IceEnv): IceServerConfig[] {
  const servers: IceServerConfig[] = [];

  const configuredStun = parseUrlList(env.EXPO_PUBLIC_WEBRTC_STUN_URLS).filter((url) =>
    /^stuns?:/i.test(url),
  );
  servers.push({
    urls: configuredStun.length > 0 ? configuredStun : [...DEFAULT_STUN_URLS],
  });

  const turnUrls = parseUrlList(env.EXPO_PUBLIC_WEBRTC_TURN_URLS).filter((url) =>
    /^turns?:/i.test(url),
  );
  const username = env.EXPO_PUBLIC_WEBRTC_TURN_USERNAME?.trim();
  const credential = env.EXPO_PUBLIC_WEBRTC_TURN_CREDENTIAL?.trim();
  if (turnUrls.length > 0 && username && credential) {
    servers.push({ urls: turnUrls, username, credential });
  }

  return servers;
}

/** Coarse connection state surfaced to the transfer UI. */
export type TransferConnectionState =
  | "new"
  | "checking"
  | "connected"
  | "disconnected"
  | "failed"
  | "closed";

/**
 * Normalizes a raw `iceConnectionState` / `connectionState` string from the
 * native peer connection into the coarse state the UI renders. Unknown
 * values degrade to "checking" (still working on it) rather than claiming
 * success or failure we have not observed.
 */
export function mapConnectionState(raw: string | undefined | null): TransferConnectionState {
  switch (raw) {
    case "new":
      return "new";
    case "checking":
      return "checking";
    case "connected":
    case "completed":
      return "connected";
    case "disconnected":
      return "disconnected";
    case "failed":
      return "failed";
    case "closed":
      return "closed";
    default:
      return "checking";
  }
}

/**
 * How long a transfer may sit without an established peer connection before
 * it is declared failed (with a retryable, user-facing error) instead of
 * hanging silently at "requesting / 0%". 25s is long enough for ICE to
 * gather + check candidate pairs across typical home networks, short enough
 * that a doomed attempt (e.g. no TURN for a CGNAT pair) fails honestly.
 */
export const CONNECTION_TIMEOUT_MS = 25_000;

export const CONNECTION_TIMEOUT_MESSAGE =
  "Could not connect directly to your partner's device. " +
  "This can happen on some networks — check both connections and try again.";

export const CONNECTION_FAILED_MESSAGE =
  "The direct connection to your partner's device failed. " +
  "Check both connections and try again.";

/**
 * Pure connection watchdog: arm it when a transfer starts connecting, feed
 * it connection-state changes, and it fires `onTimeout` exactly once if the
 * connection has not reached "connected" within the budget. Reaching
 * "connected" (or disposing, e.g. on teardown/cancel) disarms it. A
 * "failed" state is terminal for the attempt and also disarms it (the
 * caller surfaces the failure immediately rather than waiting out the
 * timeout).
 *
 * Timers are injectable so the logic is testable without real waiting.
 */
export class ConnectionWatchdog {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private settled = false;

  constructor(
    private readonly options: {
      timeoutMs?: number;
      onTimeout: () => void;
      setTimeoutFn?: (callback: () => void, ms: number) => ReturnType<typeof setTimeout>;
      clearTimeoutFn?: (timer: ReturnType<typeof setTimeout>) => void;
    },
  ) {}

  /** Starts (or restarts) the connection budget. */
  arm(): void {
    this.disarm();
    this.settled = false;
    const setTimeoutFn = this.options.setTimeoutFn ?? setTimeout;
    this.timer = setTimeoutFn(() => {
      this.timer = null;
      if (!this.settled) {
        this.settled = true;
        this.options.onTimeout();
      }
    }, this.options.timeoutMs ?? CONNECTION_TIMEOUT_MS);
  }

  /** Feeds an observed connection state into the watchdog. */
  notifyState(state: TransferConnectionState): void {
    if (state === "connected" || state === "failed" || state === "closed") {
      this.settled = true;
      this.disarm();
    }
  }

  /** Cancels any pending timeout (teardown / cancel / success). */
  dispose(): void {
    this.settled = true;
    this.disarm();
  }

  /** Whether a timeout is currently pending. */
  get isArmed(): boolean {
    return this.timer !== null;
  }

  private disarm(): void {
    if (this.timer !== null) {
      const clearTimeoutFn = this.options.clearTimeoutFn ?? clearTimeout;
      clearTimeoutFn(this.timer);
      this.timer = null;
    }
  }
}
