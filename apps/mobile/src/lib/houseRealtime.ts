import type {
  AppToHouseMessage,
  HouseActionResult,
  HouseHeroStateMessage,
  HouseInviteBroadcast,
  HouseStateBroadcast,
} from "@couple-os/contracts";
import { randomId } from "./session";
import type { CoupleSocket } from "./realtime";

/**
 * House realtime sync client (Integration Milestone 2).
 *
 * Wires the WebView bridge to the couple socket:
 * - heroState (bridge, ~4Hz on change) -> `house:state` ephemeral emit,
 *   additionally throttled/deduped here so a busy page cannot flood;
 * - actionIntent partner/reaction/invite actions -> `house:action` /
 *   `house:invite` with server ack (receiver-mode gating server-side;
 *   rejection is surfaced to the house as an honest toast intent);
 * - socket `house:state`/`house:action`/`house:invite` -> bridge
 *   partnerState/partnerAction messages. Partner character is driven
 *   ONLY by these real events; offline = last-known labelled stale.
 * - On (re)connect: `house:join` snapshot resync (states + pending
 *   invites). Couple room join/replay stays with CoupleRealtimeClient.
 *
 * Flexible: action names are open strings; new features add an intent
 * prefix mapping here or ride the generic partner action path.
 */

export interface HouseRealtimeHandlers {
  sendToHouse: (message: AppToHouseMessage) => void;
  onRejected?: (action: string, result: HouseActionResult) => void;
}

const STATE_MIN_INTERVAL_MS = 200;

export class HouseRealtimeSync {
  private lastStateAt = 0;
  private lastStateKey = "";
  private partnerOnline = false;

  constructor(
    private readonly socket: CoupleSocket,
    private readonly partnerUserId: string,
    private readonly handlers: HouseRealtimeHandlers,
  ) {}

  attach(): void {
    this.socket.on("connect", () => {
      void this.join();
    });
    this.socket.on("house:state", (state) => this.onPartnerState(state));
    this.socket.on("house:action", (event) => {
      if (event.actorUserId !== this.partnerUserId) return;
      this.handlers.sendToHouse({
        v: 1,
        type: "partnerAction",
        payload: {
          action: event.action,
          actorUserId: event.actorUserId,
          ...(event.params !== undefined ? { params: event.params } : {}),
        },
      });
    });
    this.socket.on("house:invite", (invite) => this.onInvite(invite));
    if (this.socket.connected) {
      void this.join();
    }
  }

  setPartnerOnline(online: boolean): void {
    this.partnerOnline = online;
  }

  /** Snapshot resync on join/reconnect. */
  async join(): Promise<void> {
    const result = await new Promise<
      import("@couple-os/contracts").HouseJoinResult
    >((resolve) => {
      this.socket.emit("house:join", resolve);
    });
    if (result.status !== "joined") return;
    for (const state of result.snapshot.states) {
      this.onPartnerState(state);
    }
    for (const invite of result.snapshot.pendingInvites) {
      this.onInvite(invite);
    }
  }

  /** Bridge heroState -> ephemeral socket state, throttled + deduped. */
  sendHeroState(message: HouseHeroStateMessage): void {
    const now = Date.now();
    const key = JSON.stringify(message.payload);
    if (key === this.lastStateKey) return;
    if (now - this.lastStateAt < STATE_MIN_INTERVAL_MS) return;
    this.lastStateAt = now;
    this.lastStateKey = key;
    this.socket.emit("house:state", { v: 1, ...message.payload });
  }

  /** Bridge actionIntent -> validated server action/invite. */
  async sendActionIntent(
    action: string,
    params?: Record<string, unknown>,
  ): Promise<HouseActionResult | null> {
    const clientEventId = `house-${randomId()}`;
    if (action.startsWith("invite.") && action !== "invite.accept" && action !== "invite.ignore") {
      const kind = action.slice("invite.".length);
      const result = await new Promise<HouseActionResult>((resolve) => {
        this.socket.emit("house:invite", { v: 1, kind, clientEventId }, resolve);
      });
      if (result.status === "rejected") this.handlers.onRejected?.(action, result);
      return result;
    }
    if (action === "invite.accept" || action === "invite.ignore") {
      const inviteId = typeof params?.inviteId === "string" ? params.inviteId : null;
      if (inviteId === null) return null;
      const result = await new Promise<HouseActionResult>((resolve) => {
        this.socket.emit(
          "house:invite-response",
          {
            v: 1,
            inviteId,
            response: action === "invite.accept" ? "accept" : "ignore",
            clientEventId,
          },
          resolve,
        );
      });
      if (result.status === "rejected") this.handlers.onRejected?.(action, result);
      return result;
    }
    if (action.startsWith("partner.") || action.startsWith("reaction.")) {
      const result = await new Promise<HouseActionResult>((resolve) => {
        this.socket.emit(
          "house:action",
          {
            v: 1,
            action,
            ...(params !== undefined ? { params } : {}),
            clientEventId,
          },
          resolve,
        );
      });
      if (result.status === "rejected") this.handlers.onRejected?.(action, result);
      return result;
    }
    return null; // local-only intent (object.*, wardrobe.*, ...) for now
  }

  private onPartnerState(state: HouseStateBroadcast): void {
    if (state.userId !== this.partnerUserId) return;
    this.handlers.sendToHouse({
      v: 1,
      type: "partnerState",
      payload: {
        partnerUserId: state.userId,
        mode: state.mode,
        roomId: state.roomId,
        position: state.position,
        action: state.action,
        stale: !this.partnerOnline,
        updatedAt: state.updatedAt,
      },
    });
  }

  private onInvite(invite: HouseInviteBroadcast): void {
    // Own invites echo back for reconciliation; only partner invites
    // need an accept/ignore choice in the house.
    const action =
      invite.response !== undefined
        ? `invite.${invite.response}`
        : invite.fromUserId === this.partnerUserId
          ? `invite.${invite.kind}`
          : null;
    if (action === null) return;
    this.handlers.sendToHouse({
      v: 1,
      type: "partnerAction",
      payload: {
        action,
        actorUserId: invite.responderUserId ?? invite.fromUserId,
        params: { inviteId: invite.inviteId, kind: invite.kind },
      },
    });
  }
}
