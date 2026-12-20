import { describe, expect, it, vi } from "vitest";
import {
  buildIceServers,
  ConnectionWatchdog,
  DEFAULT_STUN_URLS,
  mapConnectionState,
} from "./iceConfig";

describe("buildIceServers (COUPLE-023C)", () => {
  it("defaults to public STUN so ordinary NAT traversal is possible", () => {
    const servers = buildIceServers({});
    expect(servers).toEqual([{ urls: [...DEFAULT_STUN_URLS] }]);
    expect(servers[0]?.urls[0]).toMatch(/^stun:/);
  });

  it("uses configured STUN URLs instead of the default", () => {
    const servers = buildIceServers({
      EXPO_PUBLIC_WEBRTC_STUN_URLS: "stun:stun.example.com:3478, stuns:stun2.example.com:5349",
    });
    expect(servers).toEqual([
      { urls: ["stun:stun.example.com:3478", "stuns:stun2.example.com:5349"] },
    ]);
  });

  it("adds TURN only when urls, username and credential are all configured", () => {
    const servers = buildIceServers({
      EXPO_PUBLIC_WEBRTC_TURN_URLS: "turn:turn.example.com:3478,turns:turn.example.com:5349",
      EXPO_PUBLIC_WEBRTC_TURN_USERNAME: "couple-os",
      EXPO_PUBLIC_WEBRTC_TURN_CREDENTIAL: "from-env-only",
    });
    expect(servers).toHaveLength(2);
    expect(servers[1]).toEqual({
      urls: ["turn:turn.example.com:3478", "turns:turn.example.com:5349"],
      username: "couple-os",
      credential: "from-env-only",
    });
  });

  it("ignores a partial TURN configuration instead of failing opaquely", () => {
    for (const env of [
      { EXPO_PUBLIC_WEBRTC_TURN_URLS: "turn:turn.example.com:3478" },
      {
        EXPO_PUBLIC_WEBRTC_TURN_URLS: "turn:turn.example.com:3478",
        EXPO_PUBLIC_WEBRTC_TURN_USERNAME: "couple-os",
      },
      {
        EXPO_PUBLIC_WEBRTC_TURN_USERNAME: "couple-os",
        EXPO_PUBLIC_WEBRTC_TURN_CREDENTIAL: "from-env-only",
      },
      {
        EXPO_PUBLIC_WEBRTC_TURN_URLS: "turn:turn.example.com:3478",
        EXPO_PUBLIC_WEBRTC_TURN_USERNAME: "  ",
        EXPO_PUBLIC_WEBRTC_TURN_CREDENTIAL: "from-env-only",
      },
    ]) {
      const servers = buildIceServers(env);
      expect(servers).toHaveLength(1);
      expect(servers[0]?.urls).toEqual([...DEFAULT_STUN_URLS]);
    }
  });

  it("drops malformed entries so a typo cannot crash peer-connection setup", () => {
    const servers = buildIceServers({
      EXPO_PUBLIC_WEBRTC_STUN_URLS: "https://not-a-stun-server, stun:ok.example.com:3478",
      EXPO_PUBLIC_WEBRTC_TURN_URLS: "turn:turn.example.com:3478, garbage",
      EXPO_PUBLIC_WEBRTC_TURN_USERNAME: "couple-os",
      EXPO_PUBLIC_WEBRTC_TURN_CREDENTIAL: "from-env-only",
    });
    expect(servers[0]?.urls).toEqual(["stun:ok.example.com:3478"]);
    expect(servers[1]?.urls).toEqual(["turn:turn.example.com:3478"]);
  });

  it("falls back to default STUN when configured STUN is empty or invalid", () => {
    expect(buildIceServers({ EXPO_PUBLIC_WEBRTC_STUN_URLS: " , " })[0]?.urls).toEqual([
      ...DEFAULT_STUN_URLS,
    ]);
    expect(buildIceServers({ EXPO_PUBLIC_WEBRTC_STUN_URLS: "nope" })[0]?.urls).toEqual([
      ...DEFAULT_STUN_URLS,
    ]);
  });
});

describe("mapConnectionState (COUPLE-023C)", () => {
  it("maps native ICE/connection states to the coarse UI state", () => {
    expect(mapConnectionState("new")).toBe("new");
    expect(mapConnectionState("checking")).toBe("checking");
    expect(mapConnectionState("connected")).toBe("connected");
    expect(mapConnectionState("completed")).toBe("connected");
    expect(mapConnectionState("disconnected")).toBe("disconnected");
    expect(mapConnectionState("failed")).toBe("failed");
    expect(mapConnectionState("closed")).toBe("closed");
    expect(mapConnectionState(undefined)).toBe("checking");
    expect(mapConnectionState("something-else")).toBe("checking");
  });
});

describe("ConnectionWatchdog (COUPLE-023C)", () => {
  function fakeTimers() {
    let pending: { callback: () => void; ms: number } | null = null;
    return {
      setTimeoutFn: (callback: () => void, ms: number) => {
        pending = { callback, ms };
        return 1 as unknown as ReturnType<typeof setTimeout>;
      },
      clearTimeoutFn: () => {
        pending = null;
      },
      fire: () => {
        const current = pending;
        pending = null;
        current?.callback();
      },
      get pendingMs() {
        return pending?.ms ?? null;
      },
    };
  }

  it("fires onTimeout exactly once when the budget expires unconnected", () => {
    const timers = fakeTimers();
    const onTimeout = vi.fn();
    const watchdog = new ConnectionWatchdog({
      timeoutMs: 25_000,
      onTimeout,
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });
    watchdog.arm();
    expect(watchdog.isArmed).toBe(true);
    expect(timers.pendingMs).toBe(25_000);
    watchdog.notifyState("checking");
    expect(watchdog.isArmed).toBe(true);
    timers.fire();
    expect(onTimeout).toHaveBeenCalledTimes(1);
    // A second expiry (or late state) never re-fires.
    timers.fire();
    watchdog.notifyState("checking");
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it("does not fire when the connection establishes within the budget", () => {
    const timers = fakeTimers();
    const onTimeout = vi.fn();
    const watchdog = new ConnectionWatchdog({
      onTimeout,
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });
    watchdog.arm();
    watchdog.notifyState("connected");
    expect(watchdog.isArmed).toBe(false);
    timers.fire();
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it("disarms on failed/closed so the caller can fail fast", () => {
    const timers = fakeTimers();
    const onTimeout = vi.fn();
    const watchdog = new ConnectionWatchdog({
      onTimeout,
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });
    watchdog.arm();
    watchdog.notifyState("failed");
    expect(watchdog.isArmed).toBe(false);
    timers.fire();
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it("dispose() cancels a pending timeout (teardown/cancel)", () => {
    const timers = fakeTimers();
    const onTimeout = vi.fn();
    const watchdog = new ConnectionWatchdog({
      onTimeout,
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });
    watchdog.arm();
    watchdog.dispose();
    expect(watchdog.isArmed).toBe(false);
    timers.fire();
    expect(onTimeout).not.toHaveBeenCalled();
  });
});
