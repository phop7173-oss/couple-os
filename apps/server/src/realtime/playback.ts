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
  /**
   * Revision of the most recent deliberate intent (play/pause/seek) per
   * room. Drift reports based on an older revision are stale — they were
   * emitted before the intent was known — and must not override it.
   */
  private readonly lastIntentRevisionByRoom = new Map<string, number>();

  /** Returns the current playback state for a room (default if never set). */
  getState(movieDateId: string): PlaybackState {
    return this.stateByRoom.get(movieDateId) ?? defaultPlaybackState();
  }

  /**
   * Merges a client's playback update into the authoritative state.
   *
   * Deliberate intent (play/pause/seek; also the default for older clients
   * that send no `kind`) is always accepted last-write-wins and increments
   * the revision. Periodic drift reports (COUPLE-023C) are accepted only
   * when they are fresh and status-consistent:
   *  - drift whose `baseRevision` predates the latest intent was emitted
   *    before that intent was known and is dropped, so stale drift cannot
   *    override a partner's deliberate pause/seek;
   *  - drift never changes status — a status mismatch means the report
   *    predates a deliberate change and is dropped.
   * A dropped update returns the CURRENT state unchanged (same revision);
   * callers detect that and skip the broadcast.
   */
  update(
    movieDateId: string,
    update: {
      status: "playing" | "paused";
      position: number;
      kind?: "intent" | "drift";
      baseRevision?: number;
    },
  ): PlaybackState {
    const current = this.getState(movieDateId);
    if (update.kind === "drift") {
      const lastIntentRevision = this.lastIntentRevisionByRoom.get(movieDateId) ?? 0;
      if (update.baseRevision !== undefined && update.baseRevision < lastIntentRevision) {
        return current;
      }
      if (update.status !== current.status) {
        return current;
      }
    }
    const next: PlaybackState = {
      status: update.kind === "drift" ? current.status : update.status,
      position: Math.max(0, update.position),
      revision: current.revision + 1,
      updatedAt: nowIso(),
    };
    this.stateByRoom.set(movieDateId, next);
    if (update.kind !== "drift") {
      this.lastIntentRevisionByRoom.set(movieDateId, next.revision);
    }
    return next;
  }

  /**
   * Removes the playback state for a room. Called when a Movie Date
   * session ends or is cleaned up.
   */
  clear(movieDateId: string): void {
    this.stateByRoom.delete(movieDateId);
    this.lastIntentRevisionByRoom.delete(movieDateId);
  }
}
