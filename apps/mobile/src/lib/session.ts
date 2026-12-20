import * as SecureStore from "expo-secure-store";

/**
 * Milestone 1 session persistence.
 *
 * The session (provider access token + user id) lives in SecureStore —
 * Android Keystore-encrypted — never in AsyncStorage or SQLite. The
 * provider SDK (Clerk-first, pending Himura's account/keys) will own token
 * refresh; this module is the storage seam it plugs into, and the dev
 * identity uses the same seam so restart persistence is real in both modes.
 *
 * Access tokens are short-lived (Clerk ~60s). A stored token is therefore
 * only a hint for display/restore: the server re-verifies every request,
 * and an expired token simply yields 401s until the provider refreshes it.
 */

export interface StoredSession {
  userId: string;
  provider: string;
  accessToken: string | null;
  expiresAt: string | null;
}

export interface SessionStore {
  load(): Promise<StoredSession | null>;
  save(session: StoredSession): Promise<void>;
  clear(): Promise<void>;
}

const SESSION_KEY = "couple-os.session.v1";
const INSTALLATION_KEY = "couple-os.installation-id.v1";

export const secureSessionStore: SessionStore = {
  async load(): Promise<StoredSession | null> {
    try {
      const raw = await SecureStore.getItemAsync(SESSION_KEY);
      if (raw === null) {
        return null;
      }
      const parsed = JSON.parse(raw) as Partial<StoredSession>;
      if (typeof parsed.userId !== "string" || parsed.userId === "") {
        return null;
      }
      return {
        userId: parsed.userId,
        provider: typeof parsed.provider === "string" ? parsed.provider : "unknown",
        accessToken: typeof parsed.accessToken === "string" ? parsed.accessToken : null,
        expiresAt: typeof parsed.expiresAt === "string" ? parsed.expiresAt : null,
      };
    } catch {
      return null;
    }
  },
  async save(session: StoredSession): Promise<void> {
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
  },
  async clear(): Promise<void> {
    await SecureStore.deleteItemAsync(SESSION_KEY);
  },
};

/** In-memory store for tests. */
export function createMemorySessionStore(): SessionStore & { current: StoredSession | null } {
  const store = {
    current: null as StoredSession | null,
    async load(): Promise<StoredSession | null> {
      return store.current;
    },
    async save(session: StoredSession): Promise<void> {
      store.current = session;
    },
    async clear(): Promise<void> {
      store.current = null;
    },
  };
  return store;
}

/**
 * Stable per-installation id kept in SecureStore. Re-registering the same
 * installation refreshes the same server device row instead of consuming
 * another of the 3 device slots.
 */
export async function getOrCreateInstallationId(): Promise<string> {
  const existing = await SecureStore.getItemAsync(INSTALLATION_KEY);
  if (existing !== null && existing !== "") {
    return existing;
  }
  const id = `install-${randomId()}`;
  await SecureStore.setItemAsync(INSTALLATION_KEY, id);
  return id;
}

export function randomId(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < 24; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

// --- Access-token registry -------------------------------------------------
// The identity provider publishes the current access token here so the API
// client and realtime socket can attach it without prop-drilling. The
// provider SDK adapter will update it on every refresh.

let currentAccessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  currentAccessToken = token;
}

export function getAccessToken(): string | null {
  return currentAccessToken;
}
