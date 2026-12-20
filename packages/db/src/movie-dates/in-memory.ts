import { deriveCanStart, deriveStatus, nowIso, type MovieDateRecord } from "@couple-os/shared";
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
 * Explicitly non-persistent Movie Date store used for development and tests
 * when no PostgreSQL connection is configured.
 *
 * This is NOT a database and makes no claim of durability: state lives only
 * in the server process and is lost on restart. It exists so the readiness
 * flow is fully exercisable without Docker/Postgres (an approved
 * constraint), and so the server reports its true storage mode.
 */
export class InMemoryMovieDateStore implements MovieDateStore {
  private readonly records = new Map<string, MovieDateRecord>();

  async create(input: CreateMovieDateInput): Promise<MovieDateRecord> {
    const now = nowIso();
    const record: MovieDateRecord = {
      id: input.id,
      name: input.name,
      partnerAId: input.partnerAId,
      partnerBId: input.partnerBId,
      coupleId: input.coupleId ?? null,
      aReady: false,
      bReady: false,
      mediaSource: null,
      status: "PENDING",
      createdAt: now,
      updatedAt: now,
    };
    this.records.set(record.id, record);
    return record;
  }

  async getById(id: string): Promise<MovieDateRecord | null> {
    return this.records.get(id) ?? null;
  }

  async listForCouple(input: MovieDateCouplePartners): Promise<MovieDateRecord[]> {
    return [...this.records.values()]
      .filter(
        (record) =>
          (record.partnerAId === input.partnerAId && record.partnerBId === input.partnerBId) ||
          (record.partnerAId === input.partnerBId && record.partnerBId === input.partnerAId),
      )
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async isMember(input: { id: string; userId: string }): Promise<boolean> {
    const record = this.records.get(input.id);
    if (record === undefined) {
      return false;
    }
    return record.partnerAId === input.userId || record.partnerBId === input.userId;
  }

  async setReadiness(input: { id: string; userId: string; ready: boolean }): Promise<MovieDateRecord> {
    const record = this.records.get(input.id);
    if (record === undefined) {
      throw new MovieDateNotFoundError();
    }
    if (record.partnerAId !== input.userId && record.partnerBId !== input.userId) {
      throw new NotAMemberError();
    }
    const aReady = record.partnerAId === input.userId ? input.ready : record.aReady;
    const bReady = record.partnerBId === input.userId ? input.ready : record.bReady;
    const updated: MovieDateRecord = {
      ...record,
      aReady,
      bReady,
      status: deriveStatus(aReady, bReady, record.status, record.mediaSource !== null),
      updatedAt: nowIso(),
    };
    this.records.set(record.id, updated);
    return updated;
  }

  async start(input: { id: string; userId: string }): Promise<MovieDateRecord> {
    const record = this.records.get(input.id);
    if (record === undefined) {
      throw new MovieDateNotFoundError();
    }
    if (record.partnerAId !== input.userId && record.partnerBId !== input.userId) {
      throw new NotAMemberError();
    }
    if (!deriveCanStart(record.aReady, record.bReady, record.status, record.mediaSource !== null)) {
      throw new CannotStartMovieDateError();
    }
    const updated: MovieDateRecord = {
      ...record,
      status: "STARTED",
      updatedAt: nowIso(),
    };
    this.records.set(input.id, updated);
    return updated;
  }

  async setMediaSource(input: { id: string; userId: string; media: import("@couple-os/shared").MediaSource }): Promise<MovieDateRecord> {
    const record = this.records.get(input.id);
    if (record === undefined) {
      throw new MovieDateNotFoundError();
    }
    if (record.partnerAId !== input.userId && record.partnerBId !== input.userId) {
      throw new NotAMemberError();
    }
    if (record.mediaSource !== null) {
      throw new MediaAlreadySetError();
    }
    // Either partner may fix the media — the first to do so locks it. Choosing
    // the fixed movie is an act of readiness: the partner who picked the film
    // is immediately ready to watch it.
    const isA = record.partnerAId === input.userId;
    const aReady = isA ? true : record.aReady;
    const bReady = isA ? record.bReady : true;
    const updated: MovieDateRecord = {
      ...record,
      mediaSource: input.media,
      aReady,
      bReady,
      status: deriveStatus(aReady, bReady, record.status, true),
      updatedAt: nowIso(),
    };
    this.records.set(record.id, updated);
    return updated;
  }
}