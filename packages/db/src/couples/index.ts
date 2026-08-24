import type { DatabaseClient } from "../client";
import { InMemoryCoupleStore } from "./in-memory";
import { PostgresCoupleStore } from "./postgres";
import type { CoupleStore } from "./store";

/**
 * Selects the couple store based on whether a PostgreSQL connection is
 * configured. Without a database the server explicitly uses the
 * non-persistent in-memory store; it never fabricates database
 * connectivity.
 */
export function createCoupleStore(database: DatabaseClient): CoupleStore {
  if (database.pool === null) {
    return new InMemoryCoupleStore();
  }
  return new PostgresCoupleStore(database.pool);
}

export {
  NotCoupleMemberError,
  UserAlreadyInCoupleError,
  type CreateCoupleInput,
  type CoupleStore,
} from "./store";
export { InMemoryCoupleStore } from "./in-memory";
export { PostgresCoupleStore } from "./postgres";