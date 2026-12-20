import { and, asc, eq, gt, isNull, max, min, sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { nowIso, type DevicePlatform } from "@couple-os/shared";
import {
  coupleEvents,
  pushRegistrations,
  type CoupleEventRow,
  type PushRegistrationRow,
} from "../schema";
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
 * PostgreSQL-backed realtime store.
 *
 * `appendEvent` runs in one transaction guarded by a per-couple advisory
 * lock (`pg_advisory_xact_lock(hashtext(couple_id))`), so seq assignment
 * and the idempotency check are atomic per couple even across server
 * instances, while different couples append in parallel. The unique
 * indexes on `(couple_id, seq)` and
 * `(couple_id, actor_user_id, client_event_id)` are the backstop.
 */
export class PostgresRealtimeStore implements RealtimeStore {
  private readonly db: NodePgDatabase;

  constructor(pool: Pool) {
    this.db = drizzle(pool);
  }

  async appendEvent(input: AppendCoupleEventInput): Promise<AppendCoupleEventResult> {
    return this.db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${input.coupleId}))`,
      );
      if (input.clientEventId !== undefined) {
        const existing = await tx
          .select()
          .from(coupleEvents)
          .where(
            and(
              eq(coupleEvents.coupleId, input.coupleId),
              eq(coupleEvents.actorUserId, input.actorUserId),
              eq(coupleEvents.clientEventId, input.clientEventId),
            ),
          );
        const found = existing[0];
        if (found !== undefined) {
          return { event: rowToEvent(found), created: false };
        }
      }
      const bounds = await tx
        .select({ latest: max(coupleEvents.seq) })
        .from(coupleEvents)
        .where(eq(coupleEvents.coupleId, input.coupleId));
      const latest = bounds[0]?.latest ?? 0;
      const rows = await tx
        .insert(coupleEvents)
        .values({
          id: input.id,
          coupleId: input.coupleId,
          seq: latest + 1,
          type: input.type,
          actorUserId: input.actorUserId,
          payload: input.payload,
          clientEventId: input.clientEventId ?? null,
          createdAt: input.createdAt ?? nowIso(),
        })
        .returning();
      const row = rows[0];
      if (row === undefined) {
        throw new Error("Failed to append couple event");
      }
      return { event: rowToEvent(row), created: true };
    });
  }

  async listEventsAfter(
    coupleId: string,
    afterSeq: number,
    limit: number,
  ): Promise<CoupleEventRecord[]> {
    const rows = await this.db
      .select()
      .from(coupleEvents)
      .where(and(eq(coupleEvents.coupleId, coupleId), gt(coupleEvents.seq, afterSeq)))
      .orderBy(asc(coupleEvents.seq))
      .limit(Math.max(0, limit));
    return rows.map(rowToEvent);
  }

  async seqBounds(coupleId: string): Promise<CoupleEventSeqBounds> {
    const rows = await this.db
      .select({ earliest: min(coupleEvents.seq), latest: max(coupleEvents.seq) })
      .from(coupleEvents)
      .where(eq(coupleEvents.coupleId, coupleId));
    const row = rows[0];
    return {
      earliest: row?.earliest ?? null,
      latest: row?.latest ?? 0,
    };
  }

  async registerPushToken(
    input: RegisterPushTokenInput,
  ): Promise<PushRegistrationRecord> {
    const now = nowIso();
    const rows = await this.db
      .insert(pushRegistrations)
      .values({
        id: input.id,
        userId: input.userId,
        deviceId: input.deviceId ?? null,
        token: input.token,
        platform: input.platform,
        createdAt: now,
        updatedAt: now,
        revokedAt: null,
      })
      .onConflictDoUpdate({
        target: pushRegistrations.token,
        set: {
          userId: input.userId,
          deviceId: input.deviceId ?? null,
          platform: input.platform,
          updatedAt: now,
          revokedAt: null,
        },
      })
      .returning();
    const row = rows[0];
    if (row === undefined) {
      throw new Error("Failed to register push token");
    }
    return rowToPush(row);
  }

  async listActivePushTokens(userId: string): Promise<PushRegistrationRecord[]> {
    const rows = await this.db
      .select()
      .from(pushRegistrations)
      .where(
        and(eq(pushRegistrations.userId, userId), isNull(pushRegistrations.revokedAt)),
      )
      .orderBy(asc(pushRegistrations.createdAt));
    return rows.map(rowToPush);
  }

  async revokePushTokensForDevice(deviceId: string): Promise<number> {
    const rows = await this.db
      .update(pushRegistrations)
      .set({ revokedAt: nowIso() })
      .where(
        and(
          eq(pushRegistrations.deviceId, deviceId),
          isNull(pushRegistrations.revokedAt),
        ),
      )
      .returning({ id: pushRegistrations.id });
    return rows.length;
  }

  async revokePushToken(userId: string, token: string): Promise<boolean> {
    const rows = await this.db
      .update(pushRegistrations)
      .set({ revokedAt: nowIso() })
      .where(
        and(
          eq(pushRegistrations.userId, userId),
          eq(pushRegistrations.token, token),
          isNull(pushRegistrations.revokedAt),
        ),
      )
      .returning({ id: pushRegistrations.id });
    return rows.length > 0;
  }
}

function rowToEvent(row: CoupleEventRow): CoupleEventRecord {
  return {
    id: row.id,
    coupleId: row.coupleId,
    seq: row.seq,
    type: row.type,
    actorUserId: row.actorUserId,
    payload: row.payload,
    clientEventId: row.clientEventId,
    createdAt: row.createdAt,
  };
}

function rowToPush(row: PushRegistrationRow): PushRegistrationRecord {
  return {
    id: row.id,
    userId: row.userId,
    deviceId: row.deviceId,
    token: row.token,
    platform: row.platform as DevicePlatform,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    revokedAt: row.revokedAt,
  };
}
