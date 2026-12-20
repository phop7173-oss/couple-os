import { and, eq, or } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import {
  deriveCanStart,
  deriveStatus,
  nowIso,
  type MediaSource,
  type MovieDateRecord,
} from "@couple-os/shared";
import { movieDates, type MovieDateRow } from "../schema";
import {
  CannotStartMovieDateError,
  MediaAlreadySetError,
  MovieDateNotFoundError,
  NotAMemberError,
  type CreateMovieDateInput,
  type MovieDateCouplePartners,
  type MovieDateStore,
} from "./store";

/**
 * PostgreSQL-backed Movie Date store (production posture). Durable
 * readiness persistence. The schema source of truth lives in
 * `../schema` and is deployed through the Drizzle migration in
 * `../../drizzle`.
 */
export class PostgresMovieDateStore implements MovieDateStore {
  private readonly db: NodePgDatabase;

  constructor(pool: Pool) {
    this.db = drizzle(pool);
  }

  async create(input: CreateMovieDateInput): Promise<MovieDateRecord> {
    const now = nowIso();
    const rows = await this.db
      .insert(movieDates)
      .values({
        id: input.id,
        name: input.name,
        partnerAId: input.partnerAId,
        coupleId: input.coupleId ?? null,
        partnerBId: input.partnerBId,
        aReady: false,
        bReady: false,
        status: "PENDING",
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    const row = rows[0];
    if (row === undefined) {
      throw new Error("Failed to create Movie Date");
    }
    return rowToRecord(row);
  }

  async getById(id: string): Promise<MovieDateRecord | null> {
    const rows = await this.db.select().from(movieDates).where(eq(movieDates.id, id));
    const row = rows[0];
    return row === undefined ? null : rowToRecord(row);
  }

  async listForCouple(input: MovieDateCouplePartners): Promise<MovieDateRecord[]> {
    const rows = await this.db
      .select()
      .from(movieDates)
      .where(
        or(
          and(
            eq(movieDates.partnerAId, input.partnerAId),
            eq(movieDates.partnerBId, input.partnerBId),
          ),
          and(
            eq(movieDates.partnerAId, input.partnerBId),
            eq(movieDates.partnerBId, input.partnerAId),
          ),
        ),
      )
      .orderBy(movieDates.createdAt);
    return rows.map(rowToRecord);
  }

  async isMember(input: { id: string; userId: string }): Promise<boolean> {
    const rows = await this.db
      .select({ partnerAId: movieDates.partnerAId, partnerBId: movieDates.partnerBId })
      .from(movieDates)
      .where(eq(movieDates.id, input.id));
    const row = rows[0];
    if (row === undefined) {
      return false;
    }
    return row.partnerAId === input.userId || row.partnerBId === input.userId;
  }

  async setReadiness(input: { id: string; userId: string; ready: boolean }): Promise<MovieDateRecord> {
    const rows = await this.db.select().from(movieDates).where(eq(movieDates.id, input.id));
    const row = rows[0];
    if (row === undefined) {
      throw new MovieDateNotFoundError();
    }
    if (row.partnerAId !== input.userId && row.partnerBId !== input.userId) {
      throw new NotAMemberError();
    }
    const aReady = row.partnerAId === input.userId ? input.ready : row.aReady;
    const bReady = row.partnerBId === input.userId ? input.ready : row.bReady;
    const updated = await this.db
      .update(movieDates)
      .set({
        aReady,
        bReady,
        status: deriveStatus(aReady, bReady, row.status, row.mediaId !== null),
        updatedAt: nowIso(),
      })
      .where(eq(movieDates.id, input.id))
      .returning();
    const updatedRow = updated[0];
    if (updatedRow === undefined) {
      throw new MovieDateNotFoundError();
    }
    return rowToRecord(updatedRow);
  }

  async setMediaSource(input: { id: string; userId: string; media: MediaSource }): Promise<MovieDateRecord> {
    const rows = await this.db.select().from(movieDates).where(eq(movieDates.id, input.id));
    const row = rows[0];
    if (row === undefined) {
      throw new MovieDateNotFoundError();
    }
    if (row.partnerAId !== input.userId && row.partnerBId !== input.userId) {
      throw new NotAMemberError();
    }
    if (row.mediaId !== null) {
      throw new MediaAlreadySetError();
    }
    // Either partner may fix the media — the first to do so locks it. Choosing
    // the fixed movie is an act of readiness: the partner who picked the film
    // is immediately ready to watch it.
    const isA = row.partnerAId === input.userId;
    const aReady = isA ? true : row.aReady;
    const bReady = isA ? row.bReady : true;
    const updated = await this.db
      .update(movieDates)
      .set({
        mediaId: input.media.id,
        mediaFilename: input.media.filename,
        mediaMimeType: input.media.mimeType,
        mediaDuration: input.media.duration === null || input.media.duration === undefined ? null : String(input.media.duration),
        mediaSize: String(input.media.size),
        aReady,
        bReady,
        status: deriveStatus(aReady, bReady, row.status, true),
        updatedAt: nowIso(),
      })
      .where(eq(movieDates.id, input.id))
      .returning();
    const updatedRow = updated[0];
    if (updatedRow === undefined) {
      throw new MovieDateNotFoundError();
    }
    return rowToRecord(updatedRow);
  }

  async start(input: { id: string; userId: string }): Promise<MovieDateRecord> {
    const rows = await this.db.select().from(movieDates).where(eq(movieDates.id, input.id));
    const row = rows[0];
    if (row === undefined) {
      throw new MovieDateNotFoundError();
    }
    if (row.partnerAId !== input.userId && row.partnerBId !== input.userId) {
      throw new NotAMemberError();
    }
    if (!deriveCanStart(row.aReady, row.bReady, row.status, row.mediaId !== null)) {
      throw new CannotStartMovieDateError();
    }
    const updated = await this.db
      .update(movieDates)
      .set({ status: "STARTED", updatedAt: nowIso() })
      .where(eq(movieDates.id, input.id))
      .returning();
    const updatedRow = updated[0];
    if (updatedRow === undefined) {
      throw new MovieDateNotFoundError();
    }
    return rowToRecord(updatedRow);
  }
}

function rowToRecord(row: MovieDateRow): MovieDateRecord {
  return {
    id: row.id,
    name: row.name,
    partnerAId: row.partnerAId,
    partnerBId: row.partnerBId,
    coupleId: row.coupleId,
    aReady: row.aReady,
    bReady: row.bReady,
    mediaSource: mediaFromRow(row),
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Reconstructs the fixed media source from its safe metadata columns. */
function mediaFromRow(row: MovieDateRow): MediaSource | null {
  if (row.mediaId === null) {
    return null;
  }
  let duration: number | null = null;
  if (row.mediaDuration !== null) {
    const parsed = Number(row.mediaDuration);
    duration = Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  const size = Number(row.mediaSize ?? "0");
  return {
    id: row.mediaId,
    filename: row.mediaFilename ?? "",
    mimeType: row.mediaMimeType ?? "",
    duration,
    size: Number.isFinite(size) && size >= 0 ? size : 0,
  };
}