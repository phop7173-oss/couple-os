import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "test-renderer";
import type { CoupleView } from "@couple-os/shared";
import { CoupleProvider, useCouple } from "./couple";
import { IdentityProvider, useIdentity } from "./identity";

const validView: CoupleView = {
  id: "couple-0001",
  partnerA: { id: "user-alpha-01" },
  partnerB: { id: "user-bravo-01" },
  status: "ACTIVE",
  createdAt: "2026-08-20T00:00:00.000Z",
  updatedAt: "2026-08-20T00:00:00.000Z",
};

function stubFetchPresent(): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, status: 200, json: async () => validView })),
  );
}

function stubFetchAbsent(): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: false,
      status: 404,
      json: async () => ({ error: { code: "NO_COUPLE", message: "You are not part of a couple yet" } }),
    })),
  );
}

function stubFetchFailure(): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: false,
      status: 500,
      json: async () => ({ error: { code: "INTERNAL_ERROR", message: "Internal server error" } }),
    })),
  );
}

function Probe(): React.JSX.Element {
  const { signIn } = useIdentity();
  const { state, refresh } = useCouple();
  return (
    <div>
      <span>{state.status}</span>
      {state.status === "present" && <span>{state.couple.partnerB.id}</span>}
      {state.status === "present" && <span>{state.couple.id}</span>}
      {state.status === "error" && <span>{state.message}</span>}
      <div id="sign-in" onClick={() => signIn("user-alpha-01")} />
      <div id="refresh" onClick={() => refresh()} />
    </div>
  );
}

async function renderProbe(): Promise<ReturnType<typeof createRoot>> {
  const root = createRoot();
  await act(async () => {
    root.render(
      <IdentityProvider>
        <CoupleProvider>
          <Probe />
        </CoupleProvider>
      </IdentityProvider>,
    );
  });
  return root;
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

function findById(root: ReturnType<typeof createRoot>, id: string) {
  const matches = root.container.queryAll((instance) => instance.props?.id === id);
  return matches[0];
}

describe("CoupleProvider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is unsigned before any sign-in", async () => {
    const root = await renderProbe();
    expect(collectText(root.container.toJSON())).toContain("unsigned");
    root.unmount();
  });

  it("reports absent when the server honestly reports NO_COUPLE", async () => {
    stubFetchAbsent();
    const root = await renderProbe();

    await act(async () => {
      findById(root, "sign-in").props.onClick();
    });

    expect(collectText(root.container.toJSON())).toContain("absent");
    root.unmount();
  });

  it("exposes the server-resolved couple when one exists", async () => {
    stubFetchPresent();
    const root = await renderProbe();

    await act(async () => {
      findById(root, "sign-in").props.onClick();
    });

    const text = collectText(root.container.toJSON());
    expect(text).toContain("present");
    expect(text).toContain("user-bravo-01");
    expect(text).toContain("couple-0001");
    root.unmount();
  });

  it("reports an error when the server fails and can recover via refresh", async () => {
    stubFetchFailure();
    const root = await renderProbe();

    await act(async () => {
      findById(root, "sign-in").props.onClick();
    });

    expect(collectText(root.container.toJSON())).toContain("error");
    expect(collectText(root.container.toJSON())).toContain("Internal server error");

    stubFetchPresent();
    await act(async () => {
      findById(root, "refresh").props.onClick();
    });

    expect(collectText(root.container.toJSON())).toContain("present");
    root.unmount();
  });

  it("fails when used outside a provider", async () => {
    const uncaught: unknown[] = [];
    const root = createRoot({ onUncaughtError: (error) => uncaught.push(error) });

    let thrown: unknown = null;
    try {
      await act(async () => {
        root.render(
          <div>
            <Probe />
          </div>,
        );
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown !== null || uncaught.length > 0).toBe(true);
    root.unmount();
  });
});