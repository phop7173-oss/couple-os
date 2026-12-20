/**
 * Node-safe stand-in for expo-sqlite under test only. Migration logic is
 * tested against a fake SqlExecutor; this stub only needs to exist so
 * modules importing expo-sqlite load in the node test runner.
 */
export async function openDatabaseAsync(): Promise<never> {
  throw new Error("expo-sqlite is not available in the node test runner");
}
