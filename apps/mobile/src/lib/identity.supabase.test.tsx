import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "test-renderer";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { IdentityProvider, useIdentity } from "./identity";
import { createMemorySessionStore } from "./session";

function fakeSession(): Session {
  return {
    access_token: "access-token-value",
    refresh_token: "refresh-token-value",
    expires_at: 1_800_000_000,
    expires_in: 3600,
    token_type: "bearer",
    user: { id: "supabase-user-1" },
  } as Session;
}

function Probe(): React.JSX.Element {
  const { userId, provider, restoring, signOut } = useIdentity();
  return (
    <div>
      <span>{restoring ? "restoring" : (userId ?? "none")}</span>
      <span>{provider ?? "no-provider"}</span>
      <div id="sign-out" onClick={() => signOut()} />
    </div>
  );
}

function collectText(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string") {
    out.push(node);
    return out;
  }
  if (Array.isArray(node)) {
    node.forEach((child) => collectText(child, out));
    return out;
  }
  if (node !== null && typeof node === "object") {
    const children = (node as { children?: unknown[] }).children ?? [];
    children.forEach((child) => collectText(child, out));
  }
  return out;
}

describe("IdentityProvider with Supabase", () => {
  it("restores the Supabase session and mirrors sign-out", async () => {
    const signOut = vi.fn(async () => ({ error: null }));
    let authListener: ((event: string, session: Session | null) => void) | null = null;
    const client = {
      auth: {
        getSession: async () => ({ data: { session: fakeSession() }, error: null }),
        onAuthStateChange: (listener: (event: string, session: Session | null) => void) => {
          authListener = listener;
          return { data: { subscription: { unsubscribe: () => undefined } } };
        },
        signOut,
      },
    } as unknown as Pick<SupabaseClient, "auth">;
    const store = createMemorySessionStore();

    const root = createRoot();
    await act(async () => {
      root.render(
        <IdentityProvider sessionStore={store} supabaseClient={client}>
          <Probe />
        </IdentityProvider>,
      );
    });

    const text = collectText(root.container.toJSON());
    expect(text).toContain("supabase-user-1");
    expect(text).toContain("supabase");
    expect(store.current?.accessToken).toBe("access-token-value");

    // Token refresh / sign-in events mirror into identity.
    await act(async () => {
      authListener?.("TOKEN_REFRESHED", fakeSession());
    });
    expect(collectText(root.container.toJSON())).toContain("supabase-user-1");

    const signOutButton = root.container.queryAll(
      (instance) => instance.props?.id === "sign-out",
    )[0];
    await act(async () => {
      signOutButton?.props.onClick();
    });
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(collectText(root.container.toJSON())).toContain("none");
    root.unmount();
  });

  it("shows signed-out when Supabase has no session", async () => {
    const client = {
      auth: {
        getSession: async () => ({ data: { session: null }, error: null }),
        onAuthStateChange: () => ({
          data: { subscription: { unsubscribe: () => undefined } },
        }),
        signOut: async () => ({ error: null }),
      },
    } as unknown as Pick<SupabaseClient, "auth">;

    const root = createRoot();
    await act(async () => {
      root.render(
        <IdentityProvider sessionStore={createMemorySessionStore()} supabaseClient={client}>
          <Probe />
        </IdentityProvider>,
      );
    });
    expect(collectText(root.container.toJSON())).toContain("none");
    root.unmount();
  });
});
