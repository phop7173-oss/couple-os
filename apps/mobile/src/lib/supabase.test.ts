import { describe, expect, it } from "vitest";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import {
  createSecureStoreAdapter,
  signInWithEmail,
  signUpWithEmail,
  supabaseSessionToStored,
  type SecureStoreLike,
} from "./supabase";

function memoryStore(): SecureStoreLike & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    async getItemAsync(key) {
      return values.get(key) ?? null;
    },
    async setItemAsync(key, value) {
      values.set(key, value);
    },
    async deleteItemAsync(key) {
      values.delete(key);
    },
  };
}

describe("SecureStore session adapter", () => {
  it("round-trips a small value without chunking", async () => {
    const store = memoryStore();
    const adapter = createSecureStoreAdapter(store);
    await adapter.setItem("sb-test-auth-token", "small");
    expect(store.values.get("sb-test-auth-token")).toBe("small");
    await expect(adapter.getItem("sb-test-auth-token")).resolves.toBe("small");
  });

  it("chunks a large session and reassembles it exactly", async () => {
    const store = memoryStore();
    const adapter = createSecureStoreAdapter(store);
    const large = JSON.stringify({ access_token: "x".repeat(5000), user: { id: "u1" } });
    await adapter.setItem("sb-test-auth-token", large);
    // No single SecureStore value exceeds the chunk size.
    for (const value of store.values.values()) {
      expect(value.length).toBeLessThanOrEqual(1600);
    }
    await expect(adapter.getItem("sb-test-auth-token")).resolves.toBe(large);
  });

  it("cleans up chunks when a large value is overwritten by a small one", async () => {
    const store = memoryStore();
    const adapter = createSecureStoreAdapter(store);
    await adapter.setItem("k", "y".repeat(4000));
    expect(store.values.size).toBeGreaterThan(1);
    await adapter.setItem("k", "tiny");
    expect([...store.values.keys()]).toEqual(["k"]);
    await expect(adapter.getItem("k")).resolves.toBe("tiny");
  });

  it("removeItem deletes the manifest and every chunk", async () => {
    const store = memoryStore();
    const adapter = createSecureStoreAdapter(store);
    await adapter.setItem("k", "z".repeat(4000));
    await adapter.removeItem("k");
    expect(store.values.size).toBe(0);
    await expect(adapter.getItem("k")).resolves.toBeNull();
  });

  it("returns null when a chunk is missing instead of a corrupt session", async () => {
    const store = memoryStore();
    const adapter = createSecureStoreAdapter(store);
    await adapter.setItem("k", "z".repeat(4000));
    store.values.delete("k.chunk.1");
    await expect(adapter.getItem("k")).resolves.toBeNull();
  });
});

function fakeSession(): Session {
  return {
    access_token: "access-token-value",
    refresh_token: "refresh-token-value",
    expires_at: 1_800_000_000,
    expires_in: 3600,
    token_type: "bearer",
    user: { id: "user-uuid-1" },
  } as Session;
}

describe("Supabase session mapping", () => {
  it("maps a Supabase session into the Couple OS session seam", () => {
    expect(supabaseSessionToStored(fakeSession())).toEqual({
      userId: "user-uuid-1",
      provider: "supabase",
      accessToken: "access-token-value",
      expiresAt: new Date(1_800_000_000 * 1000).toISOString(),
    });
    expect(supabaseSessionToStored(null)).toBeNull();
  });
});

describe("email auth helpers", () => {
  it("signs in and returns the stored session", async () => {
    const client = {
      auth: {
        signInWithPassword: async (credentials: { email: string; password: string }) => {
          expect(credentials.email).toBe("partner@example.com");
          return { data: { session: fakeSession(), user: fakeSession().user }, error: null };
        },
      },
    } as unknown as Pick<SupabaseClient, "auth">;
    const result = await signInWithEmail(client, " partner@example.com ", "secret-password");
    expect(result.error).toBeNull();
    expect(result.session?.userId).toBe("user-uuid-1");
  });

  it("surfaces sign-in errors honestly", async () => {
    const client = {
      auth: {
        signInWithPassword: async () => ({
          data: { session: null, user: null },
          error: { message: "Invalid login credentials" },
        }),
      },
    } as unknown as Pick<SupabaseClient, "auth">;
    const result = await signInWithEmail(client, "partner@example.com", "wrong-password");
    expect(result.session).toBeNull();
    expect(result.error).toBe("Invalid login credentials");
  });

  it("reports confirmation-required sign-up instead of a fake session", async () => {
    const client = {
      auth: {
        signUp: async () => ({
          data: { session: null, user: { id: "user-uuid-1" } },
          error: null,
        }),
      },
    } as unknown as Pick<SupabaseClient, "auth">;
    const result = await signUpWithEmail(client, "partner@example.com", "secret-password");
    expect(result.session).toBeNull();
    expect(result.confirmationRequired).toBe(true);
    expect(result.error).toBeNull();
  });
});
