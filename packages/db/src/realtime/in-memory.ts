import { nowIso } from "@couple-os/shared";
import type {
  AppendCoupleEventInput,
  AppendCoupleEventResult,
  CoupleEventRecord,
  CoupleEventSeqBounds,
  PushRegistrationRecord,
  RealtimeStore,
  RegisterPushTokenInput,
} from "./store";

/**
 * Non-persistent realtime store for dev/tests (never claims durability).
 * Appends are serialized through a promise-chain mutex so concurrent
 * appends cannot assign the same per-couple seq, mirroring the Postgres
 * advisory-lock transaction.
 */
export class InMemoryRealtimeStore implements RealtimeStore {
  private readonly events: CoupleEventRecord[] = [];
  private readonly pushByToken = new Map<string, PushRegistrationRecord>();
  private appendChain: Promise<unknown> = Promise.resolve();

  appendEvent(input: AppendCoupleEventInput): Promise<AppendCoupleEventResult> {
    const run = this.appendChain.then(() => this.appendEventLocked(input));
    this.appendChain = run.catch(() => undefined);
    return run;
  }

  private appendEventLocked(input: AppendCoupleEventInput): AppendCoupleEventResult {
    if (input.clientEventId !== undefined) {
      const existing = this.events.find(
        (event) =>
          event.coupleId === input.coupleId &&
          event.actorUserId === input.actorUserId &&
          event.clientEventId === input.clientEventId,
      );
      if (existing !== undefined) {
        return { event: cloneEvent(existing), created: false };
      }
    }
    const latest = this.events
      .filter((event) => event.coupleId === input.coupleId)
      .reduce((max, event) => Math.max(max, event.seq), 0);
    const record: CoupleEventRecord = {
      id: input.id,
      coupleId: input.coupleId,
      seq: latest + 1,
      type: input.type,
      actorUserId: input.actorUserId,
      payload: { ...input.payload },
      clientEventId: input.clientEventId ?? null,
      createdAt: input.createdAt ?? nowIso(),
    };
    this.events.push(record);
    return { event: cloneEvent(record), created: true };
  }

  async listEventsAfter(
    coupleId: string,
    afterSeq: number,
    limit: number,
  ): Promise<CoupleEventRecord[]> {
    return this.events
      .filter((event) => event.coupleId === coupleId && event.seq > afterSeq)
      .sort((a, b) => a.seq - b.seq)
      .slice(0, Math.max(0, limit))
      .map(cloneEvent);
  }

  async seqBounds(coupleId: string): Promise<CoupleEventSeqBounds> {
    const seqs = this.events
      .filter((event) => event.coupleId === coupleId)
      .map((event) => event.seq);
    if (seqs.length === 0) {
      return { earliest: null, latest: 0 };
    }
    return { earliest: Math.min(...seqs), latest: Math.max(...seqs) };
  }

  async registerPushToken(
    input: RegisterPushTokenInput,
  ): Promise<PushRegistrationRecord> {
    const now = nowIso();
    const existing = this.pushByToken.get(input.token);
    const record: PushRegistrationRecord = {
      id: existing?.id ?? input.id,
      userId: input.userId,
      deviceId: input.deviceId ?? null,
      token: input.token,
      platform: input.platform,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      revokedAt: null,
    };
    this.pushByToken.set(input.token, record);
    return { ...record };
  }

  async listActivePushTokens(userId: string): Promise<PushRegistrationRecord[]> {
    return [...this.pushByToken.values()]
      .filter((record) => record.userId === userId && record.revokedAt === null)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((record) => ({ ...record }));
  }

  async revokePushTokensForDevice(deviceId: string): Promise<number> {
    let count = 0;
    for (const record of this.pushByToken.values()) {
      if (record.deviceId === deviceId && record.revokedAt === null) {
        this.pushByToken.set(record.token, { ...record, revokedAt: nowIso() });
        count += 1;
      }
    }
    return count;
  }

  async revokePushToken(userId: string, token: string): Promise<boolean> {
    const record = this.pushByToken.get(token);
    if (record === undefined || record.userId !== userId || record.revokedAt !== null) {
      return false;
    }
    this.pushByToken.set(token, { ...record, revokedAt: nowIso() });
    return true;
  }
}

function cloneEvent(event: CoupleEventRecord): CoupleEventRecord {
  return { ...event, payload: { ...event.payload } };
}
