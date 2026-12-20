/**
 * Node-safe stand-in for `expo-video`, used ONLY by the Vitest suite through
 * a resolver alias in `vitest.probe.config.ts`. The real package ships native
 * modules that a node test runner cannot parse. The Metro app bundle never
 * sees this file.
 *
 * `useVideoPlayer` returns a minimal inert player object and `VideoView`
 * renders a plain host element so the unit tests can assert that media is
 * reached by playback without a native video surface.
 *
 * The stub mirrors the real expo-video 57 event model closely enough to drive
 * the synchronization logic:
 * - `playingChange` fires when the `playing` state flips (delivered in tests
 *   via `_emitPlayingChange`, standing in for the asynchronous native bridge).
 * - `timeUpdate` carries `{ currentTime }` and is fired via `_emitTimeUpdate()`
 *   to simulate native drift and seek updates.
 *
 * Like the real hook, `useVideoPlayer` memoizes the player for the lifetime of
 * the mounting component (a `useRef`), so a component re-render reuses the
 * same instance. New players are recorded on the module so tests can reach the
 * exact `StubVideoPlayer` instance a component under test holds.
 */
import { createElement, useRef } from "react";

type PlayingChangeListener = (event: { isPlaying: boolean }) => void;
type TimeUpdateListener = (event: { currentTime: number }) => void;

export interface StubVideoPlayer {
  loop: boolean;
  playing: boolean;
  currentTime: number;
  timeUpdateEventInterval: number;
  play(): void;
  pause(): void;
  /** Marks the player released (native teardown). Idempotent. */
  release(): void;
  /** True once `release()` has been called. */
  _released: boolean;
  addListener(
    event: string,
    listener: (...args: unknown[]) => void,
  ): { remove(): void };
  removeAllListeners(): void;
  _playingListeners: PlayingChangeListener[];
  _timeUpdateListeners: TimeUpdateListener[];
  /** Delivers a `playingChange` event (as the native bridge would). */
  _emitPlayingChange(isPlaying: boolean): void;
  /** Delivers a `timeUpdate` event (as the native bridge would). */
  _emitTimeUpdate(): void;
}

export const createdPlayers: StubVideoPlayer[] = [];

function makePlayer(): StubVideoPlayer {
  return {
    loop: false,
    playing: false,
    currentTime: 0,
    timeUpdateEventInterval: 0.5,
    play() {
      if (this.playing) {
        return;
      }
      this.playing = true;
      for (const cb of this._playingListeners) {
        cb({ isPlaying: true });
      }
    },
    pause() {
      if (!this.playing) {
        return;
      }
      this.playing = false;
      for (const cb of this._playingListeners) {
        cb({ isPlaying: false });
      }
    },
    release() {
      this._released = true;
    },
    addListener(event: string, listener: (...args: unknown[]) => void) {
      const playing = this._playingListeners;
      const timeUpdate = this._timeUpdateListeners;
      if (event === "playingChange") {
        playing.push(listener as PlayingChangeListener);
      } else if (event === "timeUpdate") {
        timeUpdate.push(listener as TimeUpdateListener);
      }
      return {
        remove() {
          const i = playing.indexOf(listener);
          if (i >= 0) {
            playing.splice(i, 1);
          }
        },
      };
    },
    removeAllListeners() {
      this._playingListeners.length = 0;
      this._timeUpdateListeners.length = 0;
    },
    _playingListeners: [],
    _timeUpdateListeners: [],
    _released: false,
    _emitPlayingChange(isPlaying: boolean) {
      this.playing = isPlaying;
      for (const cb of this._playingListeners) {
        cb({ isPlaying });
      }
    },
    _emitTimeUpdate() {
      const currentTime = this.currentTime;
      for (const cb of this._timeUpdateListeners) {
        cb({ currentTime });
      }
    },
  };
}

export function useVideoPlayer(
  _source: unknown,
  setup?: (player: StubVideoPlayer) => void,
): StubVideoPlayer {
  const playerRef = useRef<StubVideoPlayer | null>(null);
  if (playerRef.current === null) {
    const player = makePlayer();
    setup?.(player);
    playerRef.current = player;
    createdPlayers.push(player);
  }
  return playerRef.current;
}

/**
 * Node-safe mirror of `expo-video`'s non-auto-releasing `createVideoPlayer`
 * factory. `LocalMediaPlayer` owns the lifecycle explicitly (creation in the
 * mount effect, deferred `release()` on unmount), so the stub records every
 * created player the same way `useVideoPlayer` does — the underlying
 * event/state model is identical.
 */
export function createVideoPlayer(
  _source: unknown,
  _options?: unknown,
): StubVideoPlayer {
  const player = makePlayer();
  createdPlayers.push(player);
  return player;
}

export function VideoView(props: Record<string, unknown>): React.JSX.Element {
  return createElement("div", { ...props, className: "video-view" });
}
