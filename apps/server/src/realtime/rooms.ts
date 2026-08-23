/**
 * Future authenticated Movie Date rooms.
 *
 * COUPLE-010 does NOT implement rooms or Movie Date synchronization.
 * This module documents and type-checks the shape the realtime layer will
 * use so the Movie Date task lands without rewiring:
 *
 * - one Socket.IO room per movieDateId
 * - server-authoritative state (the server is the source of truth)
 * - server-side membership re-check on join (never trust client claims)
 * - one in-memory registry per instance today; a Redis pub/sub bus when a
 *   second instance is added
 */
export type RoomKey = string;

/**
 * Socket.IO room key for a Movie Date. Membership in this room is only
 * granted after server-side validation that the socket's user is one of
 * the date's partners.
 */
export function movieDateRoom(movieDateId: string): RoomKey {
  return `movie-date:${movieDateId}`;
}

/**
 * Socket.IO room key for a couple. COUPLE-014 only establishes compatibility
 * with the realtime architecture; no couple realtime events are emitted yet.
 *
 * Future couple-scoped events (readiness, dates, memories, presence) must be
 * scoped to this room and broadcast only after the server confirms the
 * socket's user is a member of the couple — never from a client-supplied
 * couple id.
 */
export function coupleRoom(coupleId: string): RoomKey {
  return `couple:${coupleId}`;
}

export interface ValidateMembership {
  (args: { roomKey: RoomKey; userId: string }): Promise<boolean>;
}

export type RoomJoinStatus = "joined" | "rejected";

export interface RoomJoinResult {
  status: RoomJoinStatus;
}

/**
 * Join hook for a future authenticated room. Membership is always
 * validated server-side against the current user; a rejected join is
 * surfaced instead of silently admitted.
 */
export async function joinAuthenticatedRoom(
  validateMembership: ValidateMembership,
  args: { roomKey: RoomKey; userId: string },
): Promise<RoomJoinResult> {
  const allowed = await validateMembership(args);
  return { status: allowed ? "joined" : "rejected" };
}