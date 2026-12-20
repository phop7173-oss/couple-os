import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "test-renderer";
import type { LocalMediaSource } from "../lib/localMedia";
import { LocalMediaPlayer } from "./LocalMediaPlayer";
import { createdPlayers, type StubVideoPlayer } from "../testing/expo-video";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const source: LocalMediaSource = {
  uri: "file:///local/movie.mp4",
  mimeType: "video/mp4",
  filename: "movie.mp4",
};

function renderPlayer(props: Partial<React.ComponentProps<typeof LocalMediaPlayer>> = {}) {
  const root = createRoot();
  act(() => {
    root.render(
      <LocalMediaPlayer
        source={source}
        onPlay={props.onPlay}
        onPause={props.onPause}
        onTimeUpdate={props.onTimeUpdate}
        remoteState={props.remoteState}
        applyingRemote={props.applyingRemote}
      />,
    );
  });
  return root;
}

function rerenderRemote(
  root: ReturnType<typeof createRoot>,
  onPlay: unknown,
  onPause: unknown,
  onTimeUpdate: unknown,
  remoteState: React.ComponentProps<typeof LocalMediaPlayer>["remoteState"],
) {
  act(() => {
    root.render(
      <LocalMediaPlayer
        source={source}
        onPlay={onPlay as never}
        onPause={onPause as never}
        onTimeUpdate={onTimeUpdate as never}
        remoteState={remoteState}
        applyingRemote={true}
      />,
    );
  });
}

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 25));
  });
}

describe("LocalMediaPlayer — COUPLE-023 synchronization", () => {
  afterEach(() => {
    createdPlayers.length = 0;
  });

  it("applies a remote play and does NOT re-emit the asynchronous native echo", async () => {
    const onPlay = vi.fn();
    const onPause = vi.fn();

    const root = renderPlayer({ onPlay, onPause });
    const player = createdPlayers[createdPlayers.length - 1];
    expect(player).toBeTruthy();

    // A partner plays at position 120 (revision 1).
    rerenderRemote(root, onPlay, onPause, undefined, {
      status: "playing",
      position: 120,
      revision: 1,
    });
    await flush();

    // On a real device the native bridge delivers the resulting playingChange
    // in a later task (well after the apply). This is the echo of our own
    // apply and must NOT be re-broadcast — otherwise the receiver re-emits and
    // starts a feedback loop.
    act(() => {
      player?._emitPlayingChange(true);
    });
    await flush();

    expect(player?.playing).toBe(true);
    expect(onPlay).not.toHaveBeenCalled();
    expect(onPause).not.toHaveBeenCalled();
    root.unmount();
  });

  it("emits a position update when the user seeks without changing status", async () => {
    const onTimeUpdate = vi.fn();

    const root = renderPlayer({ onTimeUpdate });
    const player = createdPlayers[createdPlayers.length - 1];
    expect(player).toBeTruthy();
    // Throttle window starts at 0, so the first event always passes.

    // A native scrub only changes currentTime — it fires timeUpdate with no
    // playingChange. That seek must reach the server so the partner
    // repositions.
    act(() => {
      if (player) {
        player.currentTime = 85;
        player._emitTimeUpdate();
      }
    });

    expect(onTimeUpdate).toHaveBeenCalledTimes(1);
    expect(onTimeUpdate).toHaveBeenCalledWith(85);
    root.unmount();
  });

  it("applies a remote seek exactly once per revision (no re-apply churn)", async () => {
    const root = renderPlayer({});
    const player = createdPlayers[createdPlayers.length - 1] as StubVideoPlayer;
    expect(player).toBeTruthy();

    rerenderRemote(root, undefined, undefined, undefined, {
      status: "paused",
      position: 40,
      revision: 1,
    });
    await flush();
    expect(player.currentTime).toBe(40);

    const playSpy = vi.spyOn(player, "play");
    const pauseSpy = vi.spyOn(player, "pause");

    // Re-rendering with the same revision must NOT re-apply (no re-seek /
    // re-play churn from the per-render remoteState object identity).
    rerenderRemote(root, undefined, undefined, undefined, {
      status: "paused",
      position: 40,
      revision: 1,
    });
    await flush();
    expect(player.currentTime).toBe(40);
    expect(playSpy).not.toHaveBeenCalled();
    expect(pauseSpy).not.toHaveBeenCalled();

    // A newer revision applies the new position once.
    rerenderRemote(root, undefined, undefined, undefined, {
      status: "paused",
      position: 200,
      revision: 2,
    });
    await flush();
    expect(player.currentTime).toBe(200);
    root.unmount();
  });

  it("emits local play and pause from genuine user interaction", async () => {
    const onPlay = vi.fn();
    const onPause = vi.fn();

    renderPlayer({ onPlay, onPause });
    const player = createdPlayers[createdPlayers.length - 1];

    // Local user taps play — a playingChange with no remote apply in flight.
    act(() => {
      player?._emitPlayingChange(true);
    });
    expect(onPlay).toHaveBeenCalledTimes(1);

    // Local user pauses.
    act(() => {
      player?._emitPlayingChange(false);
    });
    expect(onPause).toHaveBeenCalledTimes(1);
  });
});

describe("LocalMediaPlayer — COUPLE-023 feedback-loop regression (real-device echo burst)", () => {
  afterEach(() => {
    createdPlayers.length = 0;
  });

  async function flush(ms = 25): Promise<void> {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    });
  }

  /**
   * A single remote play emits BOTH a seek echo (`timeUpdate`) and a
   * play echo (`playingChange`). On a real device these arrive in separate
   * later tasks and can overlap. The suppression window must cover BOTH so
   * neither is re-broadcast — otherwise the receiver re-emits and the loop
   * prevents synchronization (the COUPLE-023 human-device failure).
   */
  it("suppresses both the seek timeUpdate and the play playingChange echoes", async () => {
    const onPlay = vi.fn();
    const onPause = vi.fn();
    const onTimeUpdate = vi.fn();

    const root = renderPlayer({ onPlay, onPause, onTimeUpdate });
    const player = createdPlayers[createdPlayers.length - 1] as StubVideoPlayer;

    // Apply a remote play that seeks (position 120) and starts playback.
    act(() => {
      root.render(
        <LocalMediaPlayer
          source={source}
          onPlay={onPlay}
          onPause={onPause}
          onTimeUpdate={onTimeUpdate}
          remoteState={{ status: "playing", position: 120, revision: 1 }}
          applyingRemote
        />,
      );
    });
    await flush();

    // The seek part of the remote apply later echoes as a timeUpdate.
    act(() => {
      player._emitTimeUpdate();
    });
    await flush();
    // The play part of the remote apply later echoes as a playingChange.
    act(() => {
      player._emitPlayingChange(true);
    });
    await flush();

    expect(player.playing).toBe(true);
    expect(player.currentTime).toBe(120);
    // Neither echo may be re-broadcast.
    expect(onPlay).not.toHaveBeenCalled();
    expect(onPause).not.toHaveBeenCalled();
    expect(onTimeUpdate).not.toHaveBeenCalled();
    root.unmount();
  });

  /**
   * A single remote pause emits a pause echo (`playingChange false`). It must
   * not re-emit an onPause that would bounce back and keep the other side
   * playing/re-pausing.
   */
  it("suppresses the pause echo from a remote apply", async () => {
    const onPlay = vi.fn();
    const onPause = vi.fn();

    const root = renderPlayer({ onPlay, onPause });
    const player = createdPlayers[createdPlayers.length - 1] as StubVideoPlayer;
    // Put the local player into a playing state first (as if watching).
    act(() => {
      player._emitPlayingChange(true);
    });
    onPlay.mockClear();
    onPause.mockClear();

    // Remote partner pauses at position 70 (revision 1).
    act(() => {
      root.render(
        <LocalMediaPlayer
          source={source}
          onPlay={onPlay}
          onPause={onPause}
          remoteState={{ status: "paused", position: 70, revision: 1 }}
          applyingRemote
        />,
      );
    });
    await flush();

    // The pause echo arrives in a later task.
    act(() => {
      player._emitPlayingChange(false);
    });
    await flush();

    expect(player.playing).toBe(false);
    expect(onPause).not.toHaveBeenCalled();
    expect(onPlay).not.toHaveBeenCalled();
    root.unmount();
  });

  /**
   * A remote seek changes position without changing status. Its timeUpdate
   * echo must not be re-broadcast, because re-broadcasting the partner's own
   * seek is exactly what turns a discrete seek into a feedback loop.
   */
  it("suppresses the timeUpdate echo of a remote seek", async () => {
    const onTimeUpdate = vi.fn();

    const root = renderPlayer({ onTimeUpdate });
    const player = createdPlayers[createdPlayers.length - 1] as StubVideoPlayer;

    act(() => {
      root.render(
        <LocalMediaPlayer
          source={source}
          onTimeUpdate={onTimeUpdate}
          remoteState={{ status: "paused", position: 200, revision: 1 }}
          applyingRemote
        />,
      );
    });
    await flush();
    expect(player.currentTime).toBe(200);

    // The seek echo fires in a later task.
    act(() => {
      player._emitTimeUpdate();
    });
    await flush();

    expect(onTimeUpdate).not.toHaveBeenCalled();
    root.unmount();
  });

  /**
   * After the apply window passes, a genuine local user action must report
   * normally — the fix must not permanently silence local playback.
   */
  it("reports a genuine local action after the apply window expires", async () => {
    const onPlay = vi.fn();

    const root = renderPlayer({ onPlay });
    const player = createdPlayers[createdPlayers.length - 1] as StubVideoPlayer;

    // Remote apply that changes the player (opens the suppression window).
    act(() => {
      root.render(
        <LocalMediaPlayer
          source={source}
          onPlay={onPlay}
          remoteState={{ status: "playing", position: 120, revision: 1 }}
          applyingRemote
        />,
      );
    });
    await flush();

    // Wait past REMOTE_APPLY_WINDOW_MS (3000ms).
    await flush(3100);

    // A genuine user play now echoes and must be reported.
    act(() => {
      player._emitPlayingChange(true);
    });
    await flush();

    expect(onPlay).toHaveBeenCalledTimes(1);
    root.unmount();
  });
});

describe("LocalMediaPlayer — player lifecycle (no released shared-object id)", () => {
  afterEach(() => {
    createdPlayers.length = 0;
  });

  async function flush(): Promise<void> {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
    });
  }

  it("reuses the same live player across re-renders (never recreating on identity churn)", async () => {
    const root = renderPlayer({});
    const player = createdPlayers[createdPlayers.length - 1];
    expect(player).toBeTruthy();
    expect(player._released).toBe(false);

    // Re-render with the same source: same live player, not a new one.
    act(() => {
      root.render(<LocalMediaPlayer source={source} />);
    });
    await flush();
    expect(createdPlayers[createdPlayers.length - 1]).toBe(player);
    expect(player._released).toBe(false);
    root.unmount();
  });

  it("releases the player only after unmount and never resurrects it into a re-mounted view", async () => {
    const root = renderPlayer({});
    const player = createdPlayers[createdPlayers.length - 1];
    expect(player).toBeTruthy();

    // Unmount: the player is dropped from the tree and released after the
    // commit that removed the native view (deferred with a microtask).
    act(() => {
      root.unmount();
    });
    await flush();
    expect(player._released).toBe(true);

    // A re-mounted instance builds a BRAND-NEW player instead of reusing the
    // released one — the Activity hide→show path on a real device, where the
    // hook state survives but a released player must never reach the view.
    const next = renderPlayer({});
    const fresh = createdPlayers[createdPlayers.length - 1];
    expect(fresh).not.toBe(player);
    expect(fresh._released).toBe(false);
    next.unmount();
  });
});

describe("LocalMediaPlayer — COUPLE-023C sync hardening", () => {
  afterEach(() => {
    createdPlayers.length = 0;
    vi.useRealTimers();
  });

  async function flush(ms = 25): Promise<void> {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    });
  }

  it("reports a genuine pause inside the remote-apply window instead of swallowing it", async () => {
    const onPlay = vi.fn();
    const onPause = vi.fn();
    const root = renderPlayer({ onPlay, onPause });
    const player = createdPlayers[createdPlayers.length - 1] as StubVideoPlayer;

    // Partner presses play at 120; the apply opens the suppression window.
    rerenderRemote(root, onPlay, onPause, undefined, {
      status: "playing",
      position: 120,
      revision: 1,
    });
    await flush();
    expect(player.playing).toBe(true);

    // The local user immediately pauses — the opposite transition is not an
    // echo and must reach the partner, not be swallowed for 3 seconds.
    act(() => {
      player._emitPlayingChange(false);
    });
    expect(onPause).toHaveBeenCalledTimes(1);
    expect(onPlay).not.toHaveBeenCalled();
    root.unmount();
  });

  it("reports a genuine seek far from the remote-apply position inside the window", async () => {
    const onTimeUpdate = vi.fn();
    const root = renderPlayer({ onTimeUpdate });
    const player = createdPlayers[createdPlayers.length - 1] as StubVideoPlayer;

    rerenderRemote(root, undefined, undefined, onTimeUpdate, {
      status: "paused",
      position: 200,
      revision: 1,
    });
    await flush();
    // Echo at the applied position stays suppressed...
    act(() => {
      player._emitTimeUpdate();
    });
    expect(onTimeUpdate).not.toHaveBeenCalled();
    // ...but a genuine scrub elsewhere is reported.
    act(() => {
      player.currentTime = 400;
      player._emitTimeUpdate();
    });
    expect(onTimeUpdate).toHaveBeenCalledWith(400);
    root.unmount();
  });

  it("emits a trailing position update for a seek inside the throttle window", async () => {
    vi.useFakeTimers();
    const onTimeUpdate = vi.fn();
    const root = renderPlayer({ onTimeUpdate });
    const player = createdPlayers[createdPlayers.length - 1] as StubVideoPlayer;

    // First position report passes the throttle immediately.
    act(() => {
      player.currentTime = 10;
      player._emitTimeUpdate();
    });
    expect(onTimeUpdate).toHaveBeenCalledTimes(1);
    expect(onTimeUpdate).toHaveBeenLastCalledWith(10);

    // A paused scrub inside the 1s window produces no further timeUpdate;
    // the trailing emit must still deliver the final position.
    act(() => {
      player.currentTime = 55;
      player._emitTimeUpdate();
      player.currentTime = 60;
      player._emitTimeUpdate();
    });
    expect(onTimeUpdate).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_100);
    });
    expect(onTimeUpdate).toHaveBeenCalledTimes(2);
    expect(onTimeUpdate).toHaveBeenLastCalledWith(60);
    root.unmount();
  });
});
