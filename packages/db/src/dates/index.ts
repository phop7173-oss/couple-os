import type { DatabaseClient } from "../client";
import { InMemoryDateStore } from "./in-memory";
import { PostgresDateStore } from "./postgres";
import type { DateStore } from "./store";

/**
 * Selects the date store based on whether a PostgreSQL connection is
 * configured. Without a database the server explicitly uses the
 * non-persistent in-memory store; it never fabricates database
 * connectivity.
 */
export function createDateStore(database: DatabaseClient): DateStore {
  if (database.pool === null) {
    return new InMemoryDateStore();
  }
  return new PostgresDateStore(database.pool);
}

export { InMemoryDateStore } from "./in-memory";
export { PostgresDateStore } from "./postgres";
export type { CreateDateInput, DateStore, UpdateDateStatusInput } from "./store";
