import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "test-renderer";
import { IdentityProvider, useIdentity } from "../lib/identity";
import { SettingsScreen } from "./SettingsScreen";

const validHealth = {
  app: "couple-os-server",
  version: "0.1.0",
  uptimeSeconds: 12,
  timestamp: "2026-08-23T00:00:00.000Z",
  database: "not_configured",
};

function SignInProbe(): React.JSX.Element {
  const { signIn } = useIdentity();
  return <div id="probe-sign-in" onClick={() => signIn("user-alpha-01")} />;
}

async function renderSettings(): Promise<ReturnType<typeof createRoot>> {
  const root = createRoot();
  await act(async () => {
    root.render(
      <IdentityProvider>
        <SignInProbe />
        <SettingsScreen />
      </IdentityProvider>,
    );
  });
  return root;
}

function findById(root: ReturnType<typeof createRoot>, id: string) {
  const matches = root.container.queryAll((instance) => instance.props?.id === id);
  return matches[0];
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

describe("SettingsScreen", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports the honest unsigned-in state before any identity exists", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => validHealth })),
    );
    const root = await renderSettings();
    const text = collectText(root.container.toJSON());
    expect(text).toContain("Not signed in");
    expect(findById(root, "sign-out")).toBeUndefined();
    root.unmount();
  });

  it("shows the signed-in development identity", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => validHealth })),
    );
    const root = await renderSettings();

    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });

    expect(collectText(root.container.toJSON())).toContain("Signed in as user-alpha-01");
    root.unmount();
  });

  it("signs out and returns to the unsigned-in state", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => validHealth })),
    );
    const root = await renderSettings();

    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });
    expect(collectText(root.container.toJSON())).toContain("Signed in as user-alpha-01");

    const signOut = findById(root, "sign-out");
    expect(signOut).toBeTruthy();
    await act(async () => {
      signOut.props.onPress();
    });

    const text = collectText(root.container.toJSON());
    expect(text).toContain("Not signed in");
    expect(text).not.toContain("Signed in as user-alpha-01");
    expect(findById(root, "sign-out")).toBeUndefined();
    root.unmount();
  });
});
