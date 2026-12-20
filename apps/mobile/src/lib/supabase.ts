import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { AppState } from "react-native";
import { supabaseAnonKey, supabaseConfigured, supabaseUrl } from "./config";
import type { StoredSession } from "./session";

/**
 * Supabase Auth client (chosen over Clerk on 2026-12-20).
 *
 * Configuration is env-driven only: EXPO_PUBLIC_SUPABASE_URL +
 * EXPO_PUBLIC_SUPABASE_ANON_KEY (the anon/publishable key is public client
 * configuration). No project ref or key is hardcoded, and when the env is
 * absent this module returns `null` — the app shows an honest
 * "not configured" state instead of faking sign-in. The service-role /
 * secret key must never enter the app.
 *
 * Sessions persist in SecureStore (Android Keystore-encrypted), chunked
 * because SecureStore values are size-limited (~2 KB) and a Supabase
 * session JSON is larger. Supabase owns token refresh; the identity
 * provider mirrors the current session into the existing session seam so
 * the API client and realtime socket attach the access token.
 */

const CHUNK_SIZE = 1600;
const CHUNK_MANIFEST_PREFIX = "chunked:v1:";

export interface SecureStoreLike {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export interface SupabaseStorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

function chunkKey(key: string, index: number): string {
  return `${key}.chunk.${index}`;
}

async function readChunkCount(store: SecureStoreLike, key: string): Promise<number | null> {
  const raw = await store.getItemAsync(key);
  if (raw === null || !raw.startsWith(CHUNK_MANIFEST_PREFIX)) {
    return null;
  }
  const count = Number(raw.slice(CHUNK_MANIFEST_PREFIX.length));
  return Number.isInteger(count) && count > 0 ? count : null;
}

async function deleteChunks(store: SecureStoreLike, key: string): Promise<void> {
  const count = await readChunkCount(store, key);
  if (count !== null) {
    for (let index = 0; index < count; index += 1) {
      await store.deleteItemAsync(chunkKey(key, index));
    }
  }
}

/** SecureStore-backed storage adapter with chunking for large sessions. */
export function createSecureStoreAdapter(
  store: SecureStoreLike = SecureStore,
): SupabaseStorageAdapter {
  return {
    async getItem(key: string): Promise<string | null> {
      const raw = await store.getItemAsync(key);
      if (raw === null) {
        return null;
      }
      if (!raw.startsWith(CHUNK_MANIFEST_PREFIX)) {
        return raw;
      }
      const count = Number(raw.slice(CHUNK_MANIFEST_PREFIX.length));
      if (!Number.isInteger(count) || count <= 0) {
        return null;
      }
      const parts: string[] = [];
      for (let index = 0; index < count; index += 1) {
        const part = await store.getItemAsync(chunkKey(key, index));
        if (part === null) {
          return null;
        }
        parts.push(part);
      }
      return parts.join("");
    },
    async setItem(key: string, value: string): Promise<void> {
      await deleteChunks(store, key);
      if (value.length <= CHUNK_SIZE) {
        await store.setItemAsync(key, value);
        return;
      }
      const chunks: string[] = [];
      for (let offset = 0; offset < value.length; offset += CHUNK_SIZE) {
        chunks.push(value.slice(offset, offset + CHUNK_SIZE));
      }
      for (let index = 0; index < chunks.length; index += 1) {
        await store.setItemAsync(chunkKey(key, index), chunks[index] as string);
      }
      await store.setItemAsync(key, `${CHUNK_MANIFEST_PREFIX}${chunks.length}`);
    },
    async removeItem(key: string): Promise<void> {
      await deleteChunks(store, key);
      await store.deleteItemAsync(key);
    },
  };
}

let client: SupabaseClient | null = null;

/**
 * The shared Supabase client, or `null` when the build has no Supabase
 * configuration. Callers must handle `null` honestly.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!supabaseConfigured || supabaseUrl === null || supabaseAnonKey === null) {
    return null;
  }
  if (client === null) {
    client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: createSecureStoreAdapter(),
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
    // React Native guidance: refresh only while the app is foregrounded.
    AppState.addEventListener("change", (state) => {
      if (client === null) {
        return;
      }
      if (state === "active") {
        void client.auth.startAutoRefresh();
      } else {
        void client.auth.stopAutoRefresh();
      }
    });
  }
  return client;
}

/** Maps a Supabase session into the existing Couple OS session seam. */
export function supabaseSessionToStored(session: Session | null): StoredSession | null {
  if (session === null || session.user.id === "") {
    return null;
  }
  return {
    userId: session.user.id,
    provider: "supabase",
    accessToken: session.access_token,
    expiresAt:
      session.expires_at !== undefined ? new Date(session.expires_at * 1000).toISOString() : null,
  };
}

export interface EmailAuthResult {
  /** Stored session when sign-in/sign-up completed immediately. */
  session: StoredSession | null;
  /** True when sign-up succeeded but email confirmation is still required. */
  confirmationRequired: boolean;
  error: string | null;
}

type AuthClientLike = Pick<SupabaseClient, "auth">;

export async function signInWithEmail(
  authClient: AuthClientLike,
  email: string,
  password: string,
): Promise<EmailAuthResult> {
  const { data, error } = await authClient.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error !== null) {
    return { session: null, confirmationRequired: false, error: error.message };
  }
  return {
    session: supabaseSessionToStored(data.session),
    confirmationRequired: false,
    error: null,
  };
}

export async function signUpWithEmail(
  authClient: AuthClientLike,
  email: string,
  password: string,
): Promise<EmailAuthResult> {
  const { data, error } = await authClient.auth.signUp({ email: email.trim(), password });
  if (error !== null) {
    return { session: null, confirmationRequired: false, error: error.message };
  }
  const session = supabaseSessionToStored(data.session);
  return {
    session,
    confirmationRequired: session === null,
    error: null,
  };
}
