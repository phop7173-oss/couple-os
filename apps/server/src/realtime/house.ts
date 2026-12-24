import {
  canReceiveHouseAction,
  type HouseInviteBroadcast,
  type HouseMode,
  type HouseSnapshot,
  type HouseStateBroadcast,
  type HouseStateUpdate,
} from "@couple-os/contracts";

/**
 * House realtime state manager (Integration Milestone 2).
 *
 * In-memory, per-couple, exactly-two-partners state:
 * - last-known ephemeral character state per partner (position/room/
 *   action/mode), labelled by updatedAt so clients can mark it stale
 *   when the partner is offline — never simulated forward;
 * - pending shared-action invites awaiting accept/ignore.
 *
 * Durable record (mode changes, actions, invites) lives in the couple
 * event log via RealtimeStore.appendEvent in the socket handlers;
 * this manager is the live snapshot/gating view. Receiver-mode gating
 * reads the receiver's latest reported mode (default happy until the
 * partner first reports — the same default the prototype starts in).
 *
 * Flexible: rooms/actions/characters are open strings; new invite
 * kinds and registry actions need no manager change. One instance per
 * server process today, like presence/playback; a shared bus is the
 * documented step when a second instance is added.
 */
export class HouseStateManager {
  private readonly states = new Map<string, Map<string, HouseStateBroadcast>>();
  private readonly invites = new Map<string, Map<string, HouseInviteBroadcast>>();

  /** Records ephemeral state; returns the broadcast payload. */
  updateState(
    coupleId: string,
    userId: string,
    update: HouseStateUpdate,
    nowIso: string,
  ): HouseStateBroadcast {
    const broadcast: HouseStateBroadcast = {
      ...update,
      userId,
      updatedAt: nowIso,
    };
    let couple = this.states.get(coupleId);
    if (couple === undefined) {
      couple = new Map();
      this.states.set(coupleId, couple);
    }
    couple.set(userId, broadcast);
    return broadcast;
  }

  /** Latest reported mode, or the prototype default before first report. */
  modeOf(coupleId: string, userId: string): HouseMode {
    return this.states.get(coupleId)?.get(userId)?.mode ?? "happy";
  }

  /** Server-side receiver-mode gate for partner-directed actions. */
  canReceive(coupleId: string, receiverUserId: string, action: string): boolean {
    return canReceiveHouseAction(action, this.modeOf(coupleId, receiverUserId));
  }

  addInvite(coupleId: string, invite: HouseInviteBroadcast): void {
    let couple = this.invites.get(coupleId);
    if (couple === undefined) {
      couple = new Map();
      this.invites.set(coupleId, couple);
    }
    // Bound pending invites; oldest drop first (they expire by neglect).
    if (couple.size >= 16) {
      const oldest = couple.keys().next().value;
      if (oldest !== undefined) couple.delete(oldest);
    }
    couple.set(invite.inviteId, invite);
  }

  /**
   * Resolves an invite only by the partner it was sent to (not the
   * sender, not a third user). Returns the invite or null.
   */
  resolveInvite(
    coupleId: string,
    inviteId: string,
    responderUserId: string,
  ): HouseInviteBroadcast | null {
    const couple = this.invites.get(coupleId);
    const invite = couple?.get(inviteId);
    if (couple === undefined || invite === undefined) return null;
    if (invite.fromUserId === responderUserId) return null;
    couple.delete(inviteId);
    return invite;
  }

  snapshot(coupleId: string, serverTime: string): HouseSnapshot {
    return {
      v: 1,
      coupleId,
      states: [...(this.states.get(coupleId)?.values() ?? [])].slice(0, 2),
      pendingInvites: [...(this.invites.get(coupleId)?.values() ?? [])].slice(0, 16),
      serverTime,
    };
  }
}
