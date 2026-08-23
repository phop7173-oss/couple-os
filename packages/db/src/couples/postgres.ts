import { eq, or } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { nowIso, type CoupleRecord } from "@couple-os/shared";
import { couples, type CoupleRow } from "../schema";
import {
  UserAlreadyInCoupleError,
  type CoupleStore,
  type CreateCoupleInput,
} from "./store";

/**
 * PostgreSQL-backed couple store (production posture). Durable couple
 * identity persistence. The schema source of truth lives in `../schema` and
 * is deployed through the Drizzle migration in `../../drizzle`.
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
    const rows = await this.db
      .insert(couples)
      .values({
        id: input.id,
        partnerAId: input.partnerAId,
        partnerBId: input.partnerBId,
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
      .where(or(eq(couples.partnerAId, userId), eq(couples.partnerBId, userId)));
    const row = rows[0];
    return row === undefined ? null : rowToRecord(row);
  }

  async isMember(input: { id: string; userId: string }): Promise<boolean> {
    const record = await this.getById(input.id);
    if (record === null) {
      return false;
    }
    return record.partnerAId === input.userId || record.partnerBId === input.userId;
  }
}

function rowToRecord(row: CoupleRow): CoupleRecord {
  return {
    id: row.id,
    partnerAId: row.partnerAId,
    partnerBId: row.partnerBId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}