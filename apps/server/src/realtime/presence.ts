import { nowIso } from "@couple-os/shared";
import type { CouplePresence, PartnerPresence } from "@couple-os/contracts";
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
 * Multi-device (Milestone 2 fix): presence counts sockets per user, so a
 * user with two sockets in the room (e.g. phone + web, or a reconnect
 * overlap) stays present until their LAST socket leaves. Previously one
 * socket disconnecting deleted the user even if another remained.
 *
 * One instance is held per server process. A Redis-backed variant would be
 * required only when a second instance is introduced; no persistence is
 * claimed here — presence is inherently ephemeral session state.
 */
export class RoomPresenceTracker {
  /** room -> userId -> socketIds of that user currently in the room. */
  private readonly socketsByRoomUser = new Map<RoomKey, Map<string, Set<string>>>();
  /** Room keys each connected socket has joined, for cleanup on disconnect. */
  private readonly roomsBySocket = new Map<string, Set<RoomKey>>();
  /** The user id behind each connected socket, so cleanup knows whom to drop. */
  private readonly userBySocket = new Map<string, string>();

  /**
   * Records a user as present in a room (idempotent per socket) and returns
   * the room's full presence set after the join.
   */
  join(socketId: string, roomKey: RoomKey, userId: string): string[] {
    let users = this.socketsByRoomUser.get(roomKey);
    if (users === undefined) {
      users = new Map();
      this.socketsByRoomUser.set(roomKey, users);
    }
    let sockets = users.get(userId);
    if (sockets === undefined) {
      sockets = new Set();
      users.set(userId, sockets);
    }
    sockets.add(socketId);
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
   * the affected rooms with their (possibly reduced) presence sets. A user
   * disappears from a room only when their last socket in it leaves. Used
   * on socket disconnect so both remaining partners see an accurate room.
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
      const users = this.socketsByRoomUser.get(roomKey);
      if (users === undefined) {
        continue;
      }
      if (userId !== undefined) {
        const sockets = users.get(userId);
        sockets?.delete(socketId);
        if (sockets !== undefined && sockets.size === 0) {
          users.delete(userId);
        }
      }
      if (users.size === 0) {
        this.socketsByRoomUser.delete(roomKey);
        continue;
      }
      affected.push({ roomKey, presentUserIds: this.snapshot(roomKey) });
    }
    return affected;
  }

  /** Returns the current presence set for a room (empty when unknown). */
  snapshot(roomKey: RoomKey): string[] {
    return [...(this.socketsByRoomUser.get(roomKey)?.keys() ?? [])].sort();
  }
}

/**
 * Couple presence (Milestone 2): per-user live-socket registry behind the
 * partner-only `presence:update` snapshots.
 *
 * A user is online while at least one authenticated socket is connected
 * (any room); `deviceCount` counts distinct bound device ids (sockets
 * without a device binding count singly, so two unbound sockets read as
 * two). `lastSeenAt` is the in-memory moment the user's final socket
 * disconnected — honest session state, not persisted history, and only
 * ever exposed to the user's partner inside their couple room.
 */
export class CouplePresenceTracker {
  /** userId -> socketId -> bound deviceId (null when unbound). */
  private readonly socketsByUser = new Map<string, Map<string, string | null>>();
  private readonly userBySocket = new Map<string, string>();
  private readonly lastSeenByUser = new Map<string, string>();

  register(socketId: string, userId: string, deviceId: string | null): void {
    let sockets = this.socketsByUser.get(userId);
    if (sockets === undefined) {
      sockets = new Map();
      this.socketsByUser.set(userId, sockets);
    }
    sockets.set(socketId, deviceId);
    this.userBySocket.set(socketId, userId);
  }

  /** Removes a socket; returns its userId, or null when unknown. */
  unregister(socketId: string): string | null {
    const userId = this.userBySocket.get(socketId);
    if (userId === undefined) {
      return null;
    }
    this.userBySocket.delete(socketId);
    const sockets = this.socketsByUser.get(userId);
    sockets?.delete(socketId);
    if (sockets !== undefined && sockets.size === 0) {
      this.socketsByUser.delete(userId);
      this.lastSeenByUser.set(userId, nowIso());
    }
    return userId;
  }

  isOnline(userId: string): boolean {
    return (this.socketsByUser.get(userId)?.size ?? 0) > 0;
  }

  partnerPresence(userId: string): PartnerPresence {
    const sockets = this.socketsByUser.get(userId);
    const devices = new Set<string>();
    if (sockets !== undefined) {
      for (const [socketId, deviceId] of sockets) {
        devices.add(deviceId ?? `socket:${socketId}`);
      }
    }
    return {
      userId,
      online: devices.size > 0,
      deviceCount: devices.size,
      lastSeenAt: this.lastSeenByUser.get(userId) ?? null,
    };
  }

  snapshot(coupleId: string, partnerAId: string, partnerBId: string): CouplePresence {
    return {
      v: 1,
      coupleId,
      partners: [this.partnerPresence(partnerAId), this.partnerPresence(partnerBId)],
    };
  }
}
