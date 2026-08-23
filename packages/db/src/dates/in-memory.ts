import { nowIso, type DateRecord } from "@couple-os/shared";
import type { CreateDateInput, DateStore } from "./store";

/**
 * Explicitly non-persistent date store used for development and tests when
 * no PostgreSQL connection is configured.
 *
 * This is NOT a database and makes no claim of durability: state lives only
 * in the server process and is lost on restart. It exists so the date
 * creation flow is fully exercisable without Docker/Postgres (an approved
 * constraint), and so the server reports its true storage mode.
 */
export class InMemoryDateStore implements DateStore {
  private readonly records = new Map<string, DateRecord>();

  async create(input: CreateDateInput): Promise<DateRecord> {
    const now = nowIso();
    const record: DateRecord = {
      id: input.id,
      coupleId: input.coupleId,
      title: input.title,
      scheduledFor: input.scheduledFor,
      notes: input.notes ?? null,
      status: "PLANNED",
      createdAt: now,
      updatedAt: now,
    };
    this.records.set(record.id, record);
    return record;
  }

  async listForCouple(coupleId: string): Promise<DateRecord[]> {
    return [...this.records.values()]
      .filter((record) => record.coupleId === coupleId)
      .sort(compareByScheduledFor);
  }
}

function compareByScheduledFor(a: DateRecord, b: DateRecord): number {
  if (a.scheduledFor < b.scheduledFor) {
    return -1;
  }
  if (a.scheduledFor > b.scheduledFor) {
    return 1;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
