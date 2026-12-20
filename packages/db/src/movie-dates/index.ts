import type { DatabaseClient } from "../client";
import { InMemoryMovieDateStore } from "./in-memory";
import { PostgresMovieDateStore } from "./postgres";
import type { MovieDateStore } from "./store";

/**
 * Selects the Movie Date store based on whether a PostgreSQL connection is
 * configured. Without a database the server explicitly uses the
 * non-persistent in-memory store; it never fabricates database
 * connectivity.
 */
export function createMovieDateStore(database: DatabaseClient): MovieDateStore {
  if (database.pool === null) {
    return new InMemoryMovieDateStore();
  }
  return new PostgresMovieDateStore(database.pool);
}

export {
  CannotStartMovieDateError,
  MediaAlreadySetError,
  MovieDateNotFoundError,
  NotAMemberError,
  NotMediaCreatorError,
  type CreateMovieDateInput,
  type MovieDateCouplePartners,
  type MovieDateStore,
} from "./store";
export { InMemoryMovieDateStore } from "./in-memory";
export { PostgresMovieDateStore } from "./postgres";