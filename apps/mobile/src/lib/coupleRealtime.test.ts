import { describe, expect, it, vi } from "vitest";
import type {
  CoupleEventEnvelope,
  CoupleEventResult,
  CoupleJoinResult,
  CouplePresence,
} from "@couple-os/contracts";
import {
  CoupleRealtimeClient,
  createLocalDbSeqStore,
  type CoupleRealtimeSocket,
  type CoupleSeqStore,
} from "./coupleRealtime";
import { LocalDb, type SqlExecutor } from "./localDb";

// Milestone 2 mobile helper: join/replay cursor, paging, gap surfacing,
// dedupe, presence forwarding, seq persistence in local SQLite kv.

const presence: CouplePresence = {
  v: 1,
  coupleId: "couple-0001",
  partners: [
    { userId: "user-alpha-01", online: true, deviceCount: 1, lastSeenAt: null },
    { userId: "user-bravo-01", online: false, deviceCount: 0, lastSeenAt: null },
  ],
};

function envelope(seq: number): CoupleEventEnvelope {
  return {
    v: 1,
    coupleId: "couple-0001",
    seq,
    type: "session.ping",
    actorUserId: "user-bravo-01",
    payload: { seq },
    createdAt: new Date().toISOString(),
  };
}

function memorySeqStore(initial = 0): CoupleSeqStore & { value: number } {
  const store = {
    value: initial,
    async load() {
      return store.value;
    },
    async save(seq: number) {
      store.value = seq;
    },
  };
  return store;
}

/** Fake socket driven by a join script: one result per couple:join emit. */
function fakeSocket(joinResults: CoupleJoinResult[]) {
  const handlers = new Map<string, (arg: never) => void>();
  const joins: number[] = [];
  const socket: CoupleRealtimeSocket = {
    on(event: string, handler: (arg: never) => void) {
      handlers.set(event, handler);
    },
    emit(event: string, payload: { lastSeq?: number }, ack: (r: never) => void) {
      if (event === "couple:join") {
        joins.push(payload.lastSeq ?? -1);
        const result = joinResults.shift();
        if (result === undefined) throw new Error("unexpected couple:join");
        ack(result as never);
      } else if (event === "couple:event") {
        ack({
          status: "sent",
          event: envelope(10),
        } satisfies CoupleEventResult as never);
      }
    },
  } as CoupleRealtimeSocket;
  return {
    socket,
    joins,
    fireConnect: () => handlers.get("connect")?.(undefined as never),
    fireEvent: (event: CoupleEventEnvelope) =>
      handlers.get("couple:event")?.(event as never),
    firePresence: (value: CouplePresence) =>
      handlers.get("presence:update")?.(value as never),
  };
}

function joined(replay: CoupleEventEnvelope[], latestSeq: number, gap: boolean): CoupleJoinResult {
  return {
    status: "joined",
    coupleId: "couple-0001",
    presence,
    latestSeq,
    replay,
    gap,
  };
}

describe("CoupleRealtimeClient", () => {
  it("joins on connect with persisted lastSeq and applies replay in order", async () => {
    const seqStore = memorySeqStore(2);
    const applied: number[] = [];
    const client = new CoupleRealtimeClient(seqStore, {
      onEvent: (event) => applied.push(event.seq),
    });
    const fake = fakeSocket([joined([envelope(3), envelope(4)], 4, false)]);
    client.attach(fake.socket);
    fake.fireConnect();
    await vi.waitFor(() => expect(applied).toEqual([3, 4]));
    expect(fake.joins).toEqual([2]);
    expect(client.appliedSeq).toBe(4);
    expect(seqStore.value).toBe(4);
  });

  it("pages through truncated replay until caught up", async () => {
    const seqStore = memorySeqStore(0);
    const applied: number[] = [];
    const onGap = vi.fn();
    const client = new CoupleRealtimeClient(seqStore, {
      onEvent: (event) => applied.push(event.seq),
      onGap,
    });
    const fake = fakeSocket([
      joined([envelope(1), envelope(2)], 3, true),
      joined([envelope(3)], 3, false),
    ]);
    client.attach(fake.socket);
    await client.joinWithReplay();
    expect(fake.joins).toEqual([0, 2]);
    expect(applied).toEqual([1, 2, 3]);
    expect(onGap).not.toHaveBeenCalled();
  });

  it("surfaces unhealable gap and resets cursor to server latest", async () => {
    const seqStore = memorySeqStore(999);
    const onGap = vi.fn();
    const client = new CoupleRealtimeClient(seqStore, { onGap });
    const fake = fakeSocket([joined([], 5, true)]);
    client.attach(fake.socket);
    await client.joinWithReplay();
    expect(onGap).toHaveBeenCalledWith({ lastSeq: 999, latestSeq: 5 });
    expect(client.appliedSeq).toBe(5);
    expect(seqStore.value).toBe(5);
  });

  it("dedupes live events and forwards presence", async () => {
    const seqStore = memorySeqStore(4);
    const applied: number[] = [];
    const presences: CouplePresence[] = [];
    const client = new CoupleRealtimeClient(seqStore, {
      onEvent: (event) => applied.push(event.seq),
      onPresence: (value) => presences.push(value),
    });
    const fake = fakeSocket([]);
    client.attach(fake.socket);
    fake.fireEvent(envelope(4)); // duplicate of cursor (before load: seq 0 -> applies? no: loaded=false, lastSeq=0)
    fake.firePresence(presence);
    await vi.waitFor(() => expect(presences).toHaveLength(1));
    // First event applied once; a repeat of the same seq is deduped.
    fake.fireEvent(envelope(4));
    fake.fireEvent(envelope(5));
    await vi.waitFor(() => expect(applied).toEqual([4, 5]));
  });

  it("sendEvent applies the acked envelope to the cursor", async () => {
    const seqStore = memorySeqStore(0);
    const client = new CoupleRealtimeClient(seqStore, {});
    const fake = fakeSocket([]);
    client.attach(fake.socket);
    const result = await client.sendEvent("session.ping", { note: "hi" }, "evt-mobile-01");
    expect(result.status).toBe("sent");
    expect(client.appliedSeq).toBe(10);
    expect(seqStore.value).toBe(10);
  });

  it("join rejection is surfaced", async () => {
    const onJoinRejected = vi.fn();
    const client = new CoupleRealtimeClient(memorySeqStore(0), { onJoinRejected });
    const fake = fakeSocket([{ status: "rejected", reason: "no_active_couple" }]);
    client.attach(fake.socket);
    await client.joinWithReplay();
    expect(onJoinRejected).toHaveBeenCalledWith("no_active_couple");
  });
});

describe("createLocalDbSeqStore", () => {
  it("persists lastSeq in the SQLite kv table", async () => {
    const kv = new Map<string, string>();
    const db: SqlExecutor = {
      async execAsync() {},
      async runAsync(sql: string, params: unknown[] = []) {
        if (sql.includes("INSERT OR REPLACE INTO kv")) {
          kv.set(params[0] as string, params[1] as string);
        }
        return undefined;
      },
      async getFirstAsync<T>(sql: string, params: unknown[] = []): Promise<T | null> {
        if (sql.includes("FROM kv")) {
          const value = kv.get(params[0] as string);
          return value === undefined ? null : ({ value } as T);
        }
        return null;
      },
      async getAllAsync<T>(): Promise<T[]> {
        return [];
      },
      async withTransactionAsync(task: () => Promise<void>) {
        await task();
      },
    };
    const store = createLocalDbSeqStore(new LocalDb(db));
    expect(await store.load()).toBe(0);
    await store.save(42);
    expect(await store.load()).toBe(42);
  });
});
