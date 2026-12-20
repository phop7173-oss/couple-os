import type { DatabaseClient } from "../client";
import { InMemoryRealtimeStore } from "./in-memory";
import { PostgresRealtimeStore } from "./postgres";
import type { RealtimeStore } from "./store";

/** Selects the realtime store (event log + push registrations). */
export function createRealtimeStore(database: DatabaseClient): RealtimeStore {
  if (database.pool === null) {
    return new InMemoryRealtimeStore();
  }
  return new PostgresRealtimeStore(database.pool);
}

export type {
  AppendCoupleEventInput,
  AppendCoupleEventResult,
  CoupleEventRecord,
  CoupleEventSeqBounds,
  PushRegistrationRecord,
  RealtimeStore,
  RegisterPushTokenInput,
} from "./store";
export { InMemoryRealtimeStore } from "./in-memory";
export { PostgresRealtimeStore } from "./postgres";
