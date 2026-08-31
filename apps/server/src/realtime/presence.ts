import type { RoomKey } from "./rooms";

/**
 * Authoritative in-memory room presence registry.
 *
 * Tracks which authenticated user ids are currently connected inside each
 * Movie Date room (keyed by `movieDateRoom(movieDateId)`). The server is the
 * single source of truth for presence: a user is only recorded as present
 * after their authenticated socket successfully joins a room and is removed
 * again on disconnect. Both partners render the same set because every join
 * and disconnect re-derives and broadcasts it.
 *
 * One instance is held per server process. A Redis-backed variant would be
 * required only when a second instance is introduced; no persistence is
 * claimed here — presence is inherently ephemeral session state.
 */
export class RoomPresenceTracker {
  private readonly usersByRoom = new Map<RoomKey, Set<string>>();
  /** Room keys each connected socket has joined, for cleanup on disconnect. */
  private readonly roomsBySocket = new Map<string, Set<RoomKey>>();
  /** The user id behind each connected socket, so cleanup knows whom to drop. */
  private readonly userBySocket = new Map<string, string>();

  /**
   * Records a user as present in a room (idempotent) and returns the room's
   * full presence set after the join.
   */
  join(socketId: string, roomKey: RoomKey, userId: string): string[] {
    let users = this.usersByRoom.get(roomKey);
    if (users === undefined) {
      users = new Set();
      this.usersByRoom.set(roomKey, users);
    }
    users.add(userId);
    this.userBySocket.set(socketId, userId);

    let rooms = this.roomsBySocket.get(socketId);
    if (rooms === undefined) {
      rooms = new Set();
      this.roomsBySocket.set(socketId, rooms);
    }
    rooms.add(roomKey);

    return this.snapshot(roomKey);
  }

  /**
   * Removes a socket from every movie-date room it had joined and returns
   * the affected rooms with their (possibly reduced) presence sets. Used on
   * socket disconnect so both remaining partners see an accurate room.
   */
  removeSocket(socketId: string): Array<{ roomKey: RoomKey; presentUserIds: string[] }> {
    const rooms = this.roomsBySocket.get(socketId);
    if (rooms === undefined) {
      return [];
    }
    this.roomsBySocket.delete(socketId);
    const userId = this.userBySocket.get(socketId);
    this.userBySocket.delete(socketId);

    const affected: Array<{ roomKey: RoomKey; presentUserIds: string[] }> = [];
    for (const roomKey of rooms) {
      const users = this.usersByRoom.get(roomKey);
      if (users === undefined) {
        continue;
      }
      if (userId !== undefined) {
        users.delete(userId);
      }
      if (users.size === 0) {
        this.usersByRoom.delete(roomKey);
        continue;
      }
      affected.push({ roomKey, presentUserIds: this.snapshot(roomKey) });
    }
    return affected;
  }

  /** Returns the current presence set for a room (empty when unknown). */
  snapshot(roomKey: RoomKey): string[] {
    return [...(this.usersByRoom.get(roomKey) ?? [])].sort();
  }
}
