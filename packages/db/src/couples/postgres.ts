import { and, eq, ne, or } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { nowIso, type CoupleRecord } from "@couple-os/shared";
import { couples, users, type CoupleRow } from "../schema";
import {
  NotCoupleMemberError,
  UserAlreadyInCoupleError,
  type CoupleStore,
  type CreateCoupleInput,
} from "./store";

/**
 * PostgreSQL-backed couple store (production posture). Durable couple
 * identity and membership lifecycle persistence. The schema source of truth
 * lives in `../schema` and is deployed through the Drizzle migration in
 * `../../drizzle`.
 */
export class PostgresCoupleStore implements CoupleStore {
  private readonly db: NodePgDatabase;

  constructor(pool: Pool) {
    this.db = drizzle(pool);
  }

  async create(input: CreateCoupleInput): Promise<CoupleRecord> {
    const existingA = await this.getForUser(input.partnerAId);
    if (existingA !== null) {
      throw new UserAlreadyInCoupleError();
    }
    const existingB = await this.getForUser(input.partnerBId);
    if (existingB !== null) {
      throw new UserAlreadyInCoupleError();
    }
    const now = nowIso();
    // Partner FKs require user rows; lazy-provision stubs for identities
    // that have not called /me yet (provider subject is the id).
    for (const partnerId of [input.partnerAId, input.partnerBId]) {
      await this.db
        .insert(users)
        .values({
          id: partnerId,
          authProvider: "unknown",
          authSubject: partnerId,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing();
    }
    const rows = await this.db
      .insert(couples)
      .values({
        id: input.id,
        partnerAId: input.partnerAId,
        partnerBId: input.partnerBId,
        aConfirmed: input.confirmedBy === "A",
        bConfirmed: input.confirmedBy === "B",
        status: "PENDING",
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    const row = rows[0];
    if (row === undefined) {
      throw new Error("Failed to create couple");
    }
    return rowToRecord(row);
  }

  async getById(id: string): Promise<CoupleRecord | null> {
    const rows = await this.db.select().from(couples).where(eq(couples.id, id));
    const row = rows[0];
    return row === undefined ? null : rowToRecord(row);
  }

  async getForUser(userId: string): Promise<CoupleRecord | null> {
    const rows = await this.db
      .select()
      .from(couples)
      .where(
        and(
          or(eq(couples.partnerAId, userId), eq(couples.partnerBId, userId)),
          ne(couples.status, "DISCONNECTED"),
        ),
      );
    const row = rows[0];
    return row === undefined ? null : rowToRecord(row);
  }

  async isMember(input: { id: string; userId: string }): Promise<boolean> {
    const record = await this.getById(input.id);
    if (record === null || record.status === "DISCONNECTED") {
      return false;
    }
    return record.partnerAId === input.userId || record.partnerBId === input.userId;
  }

  async confirmMembership(input: { id: string; userId: string }): Promise<CoupleRecord> {
    const existing = await this.getById(input.id);
    if (existing === null || existing.status === "DISCONNECTED") {
      throw new NotCoupleMemberError();
    }
    if (existing.partnerAId !== input.userId && existing.partnerBId !== input.userId) {
      throw new NotCoupleMemberError();
    }
    const alreadyConfirmed =
      existing.partnerAId === input.userId ? existing.aConfirmed : existing.bConfirmed;
    if (alreadyConfirmed) {
      return existing;
    }
    const patch =
      existing.partnerAId === input.userId ? { aConfirmed: true } : { bConfirmed: true };
    const now = nowIso();
    const rows = await this.db
      .update(couples)
      .set({ ...patch, status: "ACTIVE", pairedAt: existing.pairedAt ?? now, updatedAt: now })
      .where(eq(couples.id, input.id))
      .returning();
    const row = rows[0];
    if (row === undefined) {
      throw new Error("Failed to confirm couple membership");
    }
    return rowToRecord(row);
  }

  async disconnect(id: string): Promise<CoupleRecord> {
    const existing = await this.getById(id);
    if (existing === null) {
      throw new NotCoupleMemberError();
    }
    if (existing.status === "DISCONNECTED") {
      return existing;
    }
    const now = nowIso();
    const rows = await this.db
      .update(couples)
      .set({ status: "DISCONNECTED", disconnectedAt: now, updatedAt: now })
      .where(eq(couples.id, id))
      .returning();
    const row = rows[0];
    if (row === undefined) {
      throw new NotCoupleMemberError();
    }
    return rowToRecord(row);
  }

  async remove(id: string): Promise<void> {
    const existing = await this.getById(id);
    if (existing !== null) {
      await this.disconnect(id);
    }
  }
}

function rowToRecord(row: CoupleRow): CoupleRecord {
  return {
    id: row.id,
    partnerAId: row.partnerAId,
    partnerBId: row.partnerBId,
    aConfirmed: row.aConfirmed,
    bConfirmed: row.bConfirmed,
    status: row.status,
    pairedAt: row.pairedAt,
    disconnectedAt: row.disconnectedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}