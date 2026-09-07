import type { PlaybackState } from "@couple-os/shared";
import { defaultPlaybackState, nowIso } from "@couple-os/shared";

/**
 * Authoritative in-memory playback state for every active Movie Date room.
 *
 * The server is the single source of truth for shared playback state. Each
 * room's state starts as the default paused-at-zero state and evolves only
 * through validated `playback:update` events from authenticated, authorized
 * partners inside the room.
 *
 * Playback state is ephemeral: it lives only in server memory and is not
 * persisted to the database. This is intentional — playback state is only
 * meaningful during an active session and should reset when the session
 * ends.
 */
export class PlaybackStateManager {
  private readonly stateByRoom = new Map<string, PlaybackState>();

  /** Returns the current playback state for a room (default if never set). */
  getState(movieDateId: string): PlaybackState {
    return this.stateByRoom.get(movieDateId) ?? defaultPlaybackState();
  }

  /**
   * Merges a client's playback intent into the authoritative state. The
   * revision is always incremented so stale or reordered network events are
   * safely discarded by clients. Returns the new authoritative state.
   *
   * Every update is accepted: the server is simple and last-write-wins. The
   * revision counter guarantees that clients can always identify the latest
   * state.
   */
  update(
    movieDateId: string,
    update: { status: "playing" | "paused"; position: number },
  ): PlaybackState {
    const current = this.getState(movieDateId);
    const next: PlaybackState = {
      status: update.status,
      position: Math.max(0, update.position),
      revision: current.revision + 1,
      updatedAt: nowIso(),
    };
    this.stateByRoom.set(movieDateId, next);
    return next;
  }

  /**
   * Removes the playback state for a room. Called when a Movie Date
   * session ends or is cleaned up.
   */
  clear(movieDateId: string): void {
    this.stateByRoom.delete(movieDateId);
  }
}
