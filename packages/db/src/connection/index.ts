import type { DatabaseClient } from "../client";
import type { CoupleStore } from "../couples/store";
import { InMemoryConnectionStore } from "./in-memory";
import { PostgresConnectionStore } from "./postgres";
import type { ConnectionStore } from "./store";

/**
 * Selects the connection store. The in-memory variant shares the couple
 * store instance so invite acceptance and membership stay consistent.
 */
export function createConnectionStore(
  database: DatabaseClient,
  couples: CoupleStore,
): ConnectionStore {
  if (database.pool === null) {
    return new InMemoryConnectionStore(couples);
  }
  return new PostgresConnectionStore(database.pool);
}

export {
  DeviceLimitError,
  DeviceNotFoundError,
  InviteInvalidError,
  InviteSelfAcceptError,
  type ConnectionStore,
  type CreateInviteInput,
  type EnsureUserInput,
  type InviteRecord,
  type RegisterDeviceInput,
} from "./store";
export { InMemoryConnectionStore } from "./in-memory";
export { PostgresConnectionStore } from "./postgres";
