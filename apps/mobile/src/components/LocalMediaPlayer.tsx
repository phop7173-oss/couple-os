import { useEffect, useRef, useState } from "react";
import { createVideoPlayer, VideoView, type VideoPlayer } from "expo-video";
import { StyleSheet, View } from "react-native";
import type { LocalMediaSource } from "../lib/localMedia";

export interface RemotePlaybackState {
  status: "playing" | "paused";
  position: number;
  /**
   * Authoritative monotonic version of the shared playback state. When
   * provided the player applies a given remote state at most once, so
   * repeated parent renders with the same shared state never cause a
   * re-seek or re-play churn.
   */
  revision?: number;
}

export interface LocalMediaPlayerProps {
  source: LocalMediaSource;
  /**
   * Called when the local user or the player starts playback. The position
   * is the player's current time in seconds at the moment the event fired.
   */
  onPlay?: (position: number) => void;
  /**
   * Called when the local user or the player pauses playback.
   */
  onPause?: (position: number) => void;
  /**
   * Called when the player's position changes in a way that should be shared
   * (a native seek or playback drift). Emitted at a throttled cadence so the
   * parent can broadcast a drift-correction / seek position event.
   */
  onTimeUpdate?: (position: number) => void;
  /**
   * When set, the player applies the remote shared playback state. The
   * parent sets `applyingRemote` while doing so to prevent feedback loops.
   */
  remoteState?: RemotePlaybackState | null;
  /**
   * Coarse per-render signal from the parent indicating a remote state is
   * being applied. The player also maintains its own precise suppression
   * window around each remote apply so asynchronous native player events
   * (which arrive in a later task on a real device) cannot echo back.
   */
  applyingRemote?: boolean;
}

/**
 * Minimum distance (seconds) below which we treat the local position as
 * already matching the remote position and skip re-seeking.
 */
const SEEK_EPSILON_S = 1.0;

/**
 * Minimum gap between shared position (drift/seek) events. Keeps position
 * traffic low while remaining responsive to native seeks.
 */
const POSITION_EMIT_INTERVAL_MS = 1_000;

/**
 * Window (ms) during which a programmatic remote apply suppresses ALL local
 * playback echo events. A single remote apply can drive several asynchronous
 * native events (a seek's `timeUpdate` plus the play/pause `playingChange`)
 * that arrive in separate later tasks on a real device; keeping the window
 * open for the whole burst prevents any of them from being misreported as a
 * genuine local action and re-broadcast (which would feed a sync loop).
 */
const REMOTE_APPLY_WINDOW_MS = 3_000;

/**
 * Owns a non-auto-releasing expo-video player so the native `SurfaceVideoView`
 * can never be handed a released shared-object id.
 *
 * `useVideoPlayer` releases its player in the mount effect's cleanup. When a
 * react-native-screens activity goes inactive (a route pushed on top of the
 * Movie Date screen), that cleanup runs while the component keeps its hook
 * state; on the next "show" the hook then returns the ALREADY-RELEASED
 * player, and the first re-render that re-applies the `player` prop to the
 * still-attached `SurfaceVideoView` throws
 * `Cannot use shared object that was already released`
 * (expo/expo#49601, expo/expo#48678).
 *
 * This hook fixes that without moving dependencies:
 * - the player is created fresh in the mount effect, so a hide→show (effects
 *   re-run, hook state persists) builds a new live player instead of
 *   resurrecting a released one;
 * - the live player lives in a ref consumed during render and is dropped
 *   (nulled) BEFORE the native object is destroyed, so no render can ever
 *   set a released id on the view;
 * - destruction is deferred with a microtask until after the commit, so the
 *   release can never race a view detach or an in-flight prop application.
 */
function useManagedPlayer(uri: string): VideoPlayer | null {
  const playerRef = useRef<VideoPlayer | null>(null);
  const [, setCommitted] = useState(0);

  useEffect(() => {
    const instance = createVideoPlayer({ uri });
    instance.loop = false;
    instance.timeUpdateEventInterval = 0.5;
    playerRef.current = instance;
    setCommitted((n) => n + 1);
    return () => {
      const released = playerRef.current;
      playerRef.current = null;
      queueMicrotask(() => {
        released?.release();
      });
    };
  }, [uri]);

  return playerRef.current;
}

/**
 * The media player component inside the Movie Date experience. It renders
 * the single {@link LocalMediaSource} the user selected and plays it
 * locally on this device only.
 *
 * COUPLE-023 adds synchronization: the component accepts an optional remote
 * playback state that the parent applies when a partner's action arrives
 * over the realtime layer, and it reports local playback events back so the
 * parent can broadcast them. The media file itself is never transmitted —
 * only the playback state crosses the realtime boundary.
 */
export function LocalMediaPlayer(props: LocalMediaPlayerProps): React.JSX.Element {
  const { onPlay, onPause, onTimeUpdate, remoteState } = props;
  // Time-based suppression window opened by each remote apply. Unlike a
  // boolean (which the first native echo would clear), a deadline keeps the
  // window open for the FULL async native echo burst a single remote apply
  // produces — a seek fires `timeUpdate`, a play/pause fires `playingChange`,
  // and on a real device these arrive in separate later tasks (and may even
  // overlap). Closing on the first echo would let later echoes be
  // misreported as genuine local actions and re-broadcast, feeding a loop
  // that prevents playback from ever synchronizing.
  const applyingRemoteUntilRef = useRef(0);
  // What the current remote apply is expected to echo back (COUPLE-023C).
  // Suppression must only swallow events that MATCH the apply: a genuine
  // user action inside the window (e.g. pausing right after the partner
  // pressed play) differs from the expected echo and must be reported,
  // not swallowed for 3s while the controls appear to fight the user.
  const expectedEchoRef = useRef<{
    playing?: boolean;
    position?: number;
    appliedAt: number;
    playingAfterApply: boolean;
  } | null>(null);
  // Last remote revision applied, so a state is applied at most once.
  const lastAppliedRevisionRef = useRef(-1);
  // Throttle for shared position events.
  const lastEmitAtRef = useRef(0);
  // Trailing position emit (COUPLE-023C): a seek/scrub that lands inside
  // the throttle window schedules one final emit with the latest position
  // instead of being lost (paused seeks previously never reached the
  // partner because no further timeUpdate followed).
  const trailingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trailingPositionRef = useRef<number | null>(null);

  const inRemoteApplyWindow = (): boolean => Date.now() < applyingRemoteUntilRef.current;

  const clearTrailingEmit = (): void => {
    if (trailingTimerRef.current !== null) {
      clearTimeout(trailingTimerRef.current);
      trailingTimerRef.current = null;
    }
    trailingPositionRef.current = null;
  };

  // Never emit after unmount.
  useEffect(() => clearTrailingEmit, []);

  const player = useManagedPlayer(props.source.uri);

  // --- Local play/pause: report to the parent unless it is the echo of -----
  // a remote apply. ----------------------------------------------------------

  useEffect(() => {
    if (player === null) {
      return;
    }
    const sub = player.addListener("playingChange", (event) => {
      // Suppress the echo of a remote apply for the whole apply window so
      // the receiver never re-broadcasts it. The window is time-based
      // because a remote apply can produce several native events (a seek's
      // timeUpdate, then the play/pause playingChange) that arrive in
      // separate later tasks on a real device. But only events MATCHING
      // the apply are echoes: the opposite transition inside the window is
      // a genuine user action and is reported immediately (COUPLE-023C).
      if (inRemoteApplyWindow()) {
        const expected = expectedEchoRef.current;
        if (expected?.playing === undefined || expected.playing === event.isPlaying) {
          return;
        }
        // Genuine action overriding the remote apply: close the window so
        // subsequent echoes of OUR action are not misread either.
        applyingRemoteUntilRef.current = 0;
        expectedEchoRef.current = null;
      }
      clearTrailingEmit();
      if (event.isPlaying) {
        onPlay?.(player.currentTime);
      } else {
        onPause?.(player.currentTime);
      }
    });
    return () => sub.remove();
  }, [player, onPlay, onPause]);

  // --- Shared position / seek: throttled report to the parent --------------

  useEffect(() => {
    if (player === null) {
      return;
    }
    const sub = player.addListener("timeUpdate", () => {
      // Same echo suppression as playingChange: the seek part of a remote
      // apply must not be re-broadcast. A position far from where the
      // apply put us (accounting for playback since) is a genuine local
      // seek/scrub and is reported even inside the window (COUPLE-023C).
      if (inRemoteApplyWindow()) {
        const expected = expectedEchoRef.current;
        if (expected?.position !== undefined) {
          const elapsed = expected.playingAfterApply
            ? Math.max(0, (Date.now() - expected.appliedAt) / 1000)
            : 0;
          if (Math.abs(player.currentTime - (expected.position + elapsed)) <= SEEK_EPSILON_S) {
            return;
          }
          applyingRemoteUntilRef.current = 0;
          expectedEchoRef.current = null;
        } else {
          return;
        }
      }
      const now = Date.now();
      const sinceLast = now - lastEmitAtRef.current;
      if (sinceLast >= POSITION_EMIT_INTERVAL_MS) {
        clearTrailingEmit();
        lastEmitAtRef.current = now;
        onTimeUpdate?.(player.currentTime);
      } else {
        // Inside the throttle window: remember the latest position and
        // emit it once the window opens (trailing emit / scrub debounce),
        // so the final scrub/seek position always reaches the partner.
        trailingPositionRef.current = player.currentTime;
        if (trailingTimerRef.current === null) {
          trailingTimerRef.current = setTimeout(() => {
            trailingTimerRef.current = null;
            const position = trailingPositionRef.current;
            trailingPositionRef.current = null;
            if (position !== null && !inRemoteApplyWindow()) {
              lastEmitAtRef.current = Date.now();
              onTimeUpdate?.(position);
            }
          }, POSITION_EMIT_INTERVAL_MS - sinceLast);
        }
      }
    });
    return () => sub.remove();
  }, [player, onTimeUpdate]);

  // --- Apply remote state exactly once per revision ------------------------

  useEffect(() => {
    if (remoteState === null || remoteState === undefined) {
      return;
    }
    if (player === null) {
      return;
    }
    const revision = remoteState.revision;
    if (revision !== undefined && revision <= lastAppliedRevisionRef.current) {
      // This state (or a newer one) was already applied. Skip so repeated
      // parent renders with the same shared state don't re-seek or re-play.
      return;
    }
    if (revision !== undefined) {
      lastAppliedRevisionRef.current = revision;
    }

    const targetPosition = Math.max(0, remoteState.position);
    const diff = Math.abs(player.currentTime - targetPosition);
    const seek = diff > SEEK_EPSILON_S;
    const play = remoteState.status === "playing" && !player.playing;
    const pause = remoteState.status === "paused" && player.playing;

    // Only open a suppression window if this apply actually changes the
    // player. The window must be opened BEFORE performing the seek/play/pause
    // so every asynchronous native event those calls produce (a timeUpdate
    // from the seek, a playingChange from play/pause) is recognized as an
    // echo and suppressed for the full apply window.
    const changed = seek || play || pause;
    if (changed) {
      applyingRemoteUntilRef.current = Date.now() + REMOTE_APPLY_WINDOW_MS;
      expectedEchoRef.current = {
        playing: play ? true : pause ? false : undefined,
        position: targetPosition,
        appliedAt: Date.now(),
        playingAfterApply: remoteState.status === "playing",
      };
      // A pending trailing drift from before the apply is stale now.
      clearTrailingEmit();
    }

    if (seek) {
      player.currentTime = targetPosition;
    }
    if (play) {
      player.play();
    } else if (pause) {
      player.pause();
    }
  }, [player, remoteState]);

  return (
    <View style={styles.wrap}>
      {player === null ? (
        <View style={styles.video} />
      ) : (
        <VideoView
          style={styles.video}
          player={player}
          nativeControls
          allowsPictureInPicture={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#000",
  },
  video: {
    width: "100%",
    aspectRatio: 16 / 9,
  },
});
