import { and, asc, eq } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { nowIso, type DateRecord } from "@couple-os/shared";
import { dates, type DateRow } from "../schema";
import type { CreateDateInput, DateStore, UpdateDateStatusInput } from "./store";

/**
 * PostgreSQL-backed date store (production posture). Durable shared-date
 * persistence. The schema source of truth lives in `../schema` and is
 * deployed through the Drizzle migration in `../../drizzle`.
 */
export class PostgresDateStore implements DateStore {
  private readonly db: NodePgDatabase;

  constructor(pool: Pool) {
    this.db = drizzle(pool);
  }

  async create(input: CreateDateInput): Promise<DateRecord> {
    const now = nowIso();
    const rows = await this.db
      .insert(dates)
      .values({
        id: input.id,
        coupleId: input.coupleId,
        title: input.title,
        scheduledFor: input.scheduledFor,
        notes: input.notes ?? null,
        location: input.location ?? null,
        status: "PLANNED",
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    const row = rows[0];
    if (row === undefined) {
      throw new Error("Failed to create date");
    }
    return rowToRecord(row);
  }

  async listForCouple(coupleId: string): Promise<DateRecord[]> {
    const rows = await this.db
      .select()
      .from(dates)
      .where(eq(dates.coupleId, coupleId))
      .orderBy(asc(dates.scheduledFor), asc(dates.id));
    return rows.map(rowToRecord);
  }

  async getForCouple(coupleId: string, dateId: string): Promise<DateRecord | null> {
    const rows = await this.db
      .select()
      .from(dates)
      .where(and(eq(dates.id, dateId), eq(dates.coupleId, coupleId)))
      .limit(1);
    const row = rows[0];
    return row === undefined ? null : rowToRecord(row);
  }

  async updateStatus(input: UpdateDateStatusInput): Promise<DateRecord | null> {
    const rows = await this.db
      .update(dates)
      .set({ status: input.status, updatedAt: nowIso() })
      // The couple scope is part of the statement itself, so a foreign
      // couple's date is untouched and indistinguishable from a missing one.
      .where(and(eq(dates.id, input.dateId), eq(dates.coupleId, input.coupleId)))
      .returning();
    const row = rows[0];
    return row === undefined ? null : rowToRecord(row);
  }
}

function rowToRecord(row: DateRow): DateRecord {
  return {
    id: row.id,
    coupleId: row.coupleId,
    title: row.title,
    scheduledFor: row.scheduledFor,
    notes: row.notes,
    location: row.location,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
