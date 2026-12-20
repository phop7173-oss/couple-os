import type {
  CoupleEventEnvelope,
  CoupleEventResult,
  CoupleJoinResult,
  CouplePresence,
} from "@couple-os/contracts";
import { getLocalDb, type LocalDb } from "./localDb";
import { randomId } from "./session";
import type { CoupleSocket } from "./realtime";

/**
 * Milestone 2 mobile couple-realtime helper: presence + event-log replay
 * over the shared authenticated socket.
 *
 * The client durably tracks the highest applied `seq` (SQLite kv via the
 * local DB foundation) and presents it as `lastSeq` on every
 * `couple:join` — including automatic reconnects — so the server replays
 * exactly what was missed. Replay batches are bounded server-side; when
 * a batch is truncated this helper re-joins with the advanced cursor to
 * fetch the next batch. A `gap` that cannot be healed by paging (log
 * pruned, or cursor ahead of the server) is surfaced via `onGap` so the
 * app resyncs shared state from the HTTP API instead of trusting
 * continuity. Duplicate deliveries (replay overlap, own broadcast) are
 * deduped by seq.
 *
 * This is the lib layer only; screens consume `onPresence`/`onEvent`.
 * No UI redesign is bundled with Milestone 2.
 */

export interface CoupleSeqStore {
  load(): Promise<number>;
  save(seq: number): Promise<void>;
}

const LAST_SEQ_KEY = "couple-event-last-seq";

/** Seq cursor persisted in the local SQLite kv table. */
export function createLocalDbSeqStore(db: LocalDb): CoupleSeqStore {
  return {
    async load(): Promise<number> {
      const raw = await db.getKv(LAST_SEQ_KEY);
      const parsed = raw === null ? 0 : Number.parseInt(raw, 10);
      return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
    },
    async save(seq: number): Promise<void> {
      await db.setKv(LAST_SEQ_KEY, String(seq));
    },
  };
}

/** Default store backed by the shared local database. */
export function createDefaultSeqStore(): CoupleSeqStore {
  let cached: Promise<CoupleSeqStore> | null = null;
  const store = (): Promise<CoupleSeqStore> => {
    cached ??= getLocalDb().then(createLocalDbSeqStore);
    return cached;
  };
  return {
    load: async () => (await store()).load(),
    save: async (seq) => (await store()).save(seq),
  };
}

export interface CoupleRealtimeHandlers {
  onEvent?: (event: CoupleEventEnvelope) => void;
  onPresence?: (presence: CouplePresence) => void;
  /** Replay could not be made continuous; resync shared state via HTTP. */
  onGap?: (info: { lastSeq: number; latestSeq: number }) => void;
  onJoinRejected?: (reason: string) => void;
}

/** Minimal socket surface the helper needs (real Socket.IO or test fake). */
export interface CoupleRealtimeSocket {
  on(event: "connect", handler: () => void): unknown;
  on(event: "couple:event", handler: (event: CoupleEventEnvelope) => void): unknown;
  on(event: "presence:update", handler: (presence: CouplePresence) => void): unknown;
  emit(
    event: "couple:join",
    payload: { lastSeq: number },
    ack: (result: CoupleJoinResult) => void,
  ): unknown;
  emit(
    event: "couple:event",
    payload: { type: string; payload: Record<string, unknown>; clientEventId: string },
    ack: (result: CoupleEventResult) => void,
  ): unknown;
}

const MAX_REPLAY_PAGES = 20;

export class CoupleRealtimeClient {
  private lastSeq = 0;
  private loaded = false;
  private socket: CoupleRealtimeSocket | null = null;

  constructor(
    private readonly seqStore: CoupleSeqStore = createDefaultSeqStore(),
    private readonly handlers: CoupleRealtimeHandlers = {},
  ) {}

  get appliedSeq(): number {
    return this.lastSeq;
  }

  /**
   * Wires the helper to a socket: joins (with replay) on every connect,
   * applies live events, forwards presence. Returns nothing; the socket
   * lifecycle stays with the caller.
   */
  attach(socket: CoupleSocket | CoupleRealtimeSocket): void {
    this.socket = socket as CoupleRealtimeSocket;
    this.socket.on("connect", () => {
      void this.joinWithReplay();
    });
    this.socket.on("couple:event", (event) => {
      void this.applyEvent(event);
    });
    this.socket.on("presence:update", (presence) => {
      this.handlers.onPresence?.(presence);
    });
  }

  /** Joins the couple room and drains replay pages until caught up. */
  async joinWithReplay(): Promise<CoupleJoinResult | null> {
    if (this.socket === null) {
      return null;
    }
    if (!this.loaded) {
      this.lastSeq = await this.seqStore.load().catch(() => 0);
      this.loaded = true;
    }
    let result: CoupleJoinResult | null = null;
    for (let page = 0; page < MAX_REPLAY_PAGES; page += 1) {
      result = await this.emitJoin(this.lastSeq);
      if (result.status === "rejected") {
        this.handlers.onJoinRejected?.(result.reason);
        return result;
      }
      this.handlers.onPresence?.(result.presence);
      for (const event of result.replay) {
        await this.applyEvent(event);
      }
      if (!result.gap) {
        return result;
      }
      const lastReplaySeq = result.replay[result.replay.length - 1]?.seq;
      const truncated =
        lastReplaySeq !== undefined && lastReplaySeq < result.latestSeq;
      if (truncated && this.lastSeq < result.latestSeq) {
        continue; // fetch the next replay page from the advanced cursor
      }
      // Unhealable gap (pruned log or cursor ahead of server): surface it
      // and reset the cursor to the server's latest so live events flow.
      this.handlers.onGap?.({ lastSeq: this.lastSeq, latestSeq: result.latestSeq });
      this.lastSeq = result.latestSeq;
      await this.seqStore.save(this.lastSeq).catch(() => undefined);
      return result;
    }
    return result;
  }

  /**
   * Appends one couple event. The clientEventId is generated here unless
   * supplied (retrying with the same id is idempotent server-side). The
   * acked envelope is applied locally so the sender's cursor advances
   * even if its own broadcast is missed.
   */
  async sendEvent(
    type: string,
    payload: Record<string, unknown>,
    clientEventId: string = `evt-${randomId()}`,
  ): Promise<CoupleEventResult> {
    if (this.socket === null) {
      return { status: "rejected", reason: "unauthorized" };
    }
    const socket = this.socket;
    const result = await new Promise<CoupleEventResult>((resolve) => {
      socket.emit("couple:event", { type, payload, clientEventId }, resolve);
    });
    if (result.status === "sent") {
      await this.applyEvent(result.event);
    }
    return result;
  }

  private emitJoin(lastSeq: number): Promise<CoupleJoinResult> {
    const socket = this.socket as CoupleRealtimeSocket;
    return new Promise((resolve) => {
      socket.emit("couple:join", { lastSeq }, resolve);
    });
  }

  private async applyEvent(event: CoupleEventEnvelope): Promise<void> {
    if (event.seq <= this.lastSeq) {
      return; // duplicate delivery (replay overlap / own broadcast)
    }
    this.lastSeq = event.seq;
    await this.seqStore.save(this.lastSeq).catch(() => undefined);
    this.handlers.onEvent?.(event);
  }
}
