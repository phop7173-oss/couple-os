import { nowIso, type CoupleRecord } from "@couple-os/shared";
import {
  NotCoupleMemberError,
  UserAlreadyInCoupleError,
  type CoupleStore,
  type CreateCoupleInput,
} from "./store";

/**
 * Explicitly non-persistent couple store used for development and tests when
 * no PostgreSQL connection is configured.
 *
 * This is NOT a database and makes no claim of durability: state lives only
 * in the server process and is lost on restart. It exists so the couple
 * identity and membership lifecycle flows are fully exercisable without
 * Docker/Postgres (an approved constraint) and so the server reports its
 * true storage mode.
 */
export class InMemoryCoupleStore implements CoupleStore {
  private readonly records = new Map<string, CoupleRecord>();

  async create(input: CreateCoupleInput): Promise<CoupleRecord> {
    for (const record of this.records.values()) {
      if (record.status === "DISCONNECTED") {
        continue;
      }
      if (record.partnerAId === input.partnerAId || record.partnerBId === input.partnerAId) {
        throw new UserAlreadyInCoupleError();
      }
      if (record.partnerAId === input.partnerBId || record.partnerBId === input.partnerBId) {
        throw new UserAlreadyInCoupleError();
      }
    }
    const now = nowIso();
    const record: CoupleRecord = {
      id: input.id,
      partnerAId: input.partnerAId,
      partnerBId: input.partnerBId,
      aConfirmed: input.confirmedBy === "A",
      bConfirmed: input.confirmedBy === "B",
      status: "PENDING",
      pairedAt: null,
      disconnectedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.records.set(record.id, record);
    return record;
  }

  async getById(id: string): Promise<CoupleRecord | null> {
    return this.records.get(id) ?? null;
  }

  async getForUser(userId: string): Promise<CoupleRecord | null> {
    for (const record of this.records.values()) {
      if (record.status === "DISCONNECTED") {
        continue;
      }
      if (record.partnerAId === userId || record.partnerBId === userId) {
        return record;
      }
    }
    return null;
  }

  async isMember(input: { id: string; userId: string }): Promise<boolean> {
    const record = this.records.get(input.id);
    if (record === undefined || record.status === "DISCONNECTED") {
      return false;
    }
    return record.partnerAId === input.userId || record.partnerBId === input.userId;
  }

  async confirmMembership(input: { id: string; userId: string }): Promise<CoupleRecord> {
    const record = this.records.get(input.id);
    if (record === undefined || record.status === "DISCONNECTED") {
      throw new NotCoupleMemberError();
    }
    const confirmed =
      record.partnerAId === input.userId
        ? "aConfirmed"
        : record.partnerBId === input.userId
          ? "bConfirmed"
          : null;
    if (confirmed === null) {
      throw new NotCoupleMemberError();
    }
    if (!record[confirmed]) {
      const now = nowIso();
      const aConfirmed = confirmed === "aConfirmed" ? true : record.aConfirmed;
      const bConfirmed = confirmed === "bConfirmed" ? true : record.bConfirmed;
      const active = aConfirmed && bConfirmed;
      const updated: CoupleRecord = {
        ...record,
        [confirmed]: true,
        status: active ? "ACTIVE" : "PENDING",
        pairedAt: active ? (record.pairedAt ?? now) : record.pairedAt,
        updatedAt: now,
      };
      this.records.set(record.id, updated);
      return updated;
    }
    return record;
  }

  async disconnect(id: string): Promise<CoupleRecord> {
    const record = this.records.get(id);
    if (record === undefined) {
      throw new NotCoupleMemberError();
    }
    if (record.status === "DISCONNECTED") {
      return record;
    }
    const now = nowIso();
    const updated: CoupleRecord = {
      ...record,
      status: "DISCONNECTED",
      disconnectedAt: now,
      updatedAt: now,
    };
    this.records.set(id, updated);
    return updated;
  }

  async remove(id: string): Promise<void> {
    if (this.records.has(id)) {
      await this.disconnect(id);
    }
  }
}