/** Node-safe in-memory stand-in for expo-secure-store under test only. */
const values = new Map<string, string>();

export async function getItemAsync(key: string): Promise<string | null> {
  return values.get(key) ?? null;
}

export async function setItemAsync(key: string, value: string): Promise<void> {
  values.set(key, value);
}

export async function deleteItemAsync(key: string): Promise<void> {
  values.delete(key);
}

export function __clearSecureStoreForTests(): void {
  values.clear();
}
