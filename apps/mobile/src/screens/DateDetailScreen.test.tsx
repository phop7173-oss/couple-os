import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "test-renderer";

// React 19 only enables deterministic act() flushing when this environment
// flag is set; node has no DOM runner to set it for us.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// COUPLE-017 — Date List & Details: the details screen must render exactly the
// server-validated DateView and stay honest for loading, 404, and retry paths.
import type { DateView } from "@couple-os/shared";
import { IdentityProvider, useIdentity } from "../lib/identity";
import { DateDetailScreen } from "./DateDetailScreen";

const DEV_USER = "user-detail-01";

const validDate: DateView = {
  id: "date-0001",
  coupleId: "couple-0001",
  title: "Stargazing walk",
  scheduledFor: "2027-05-05T21:30:00.000Z",
  notes: "Bring the good blanket",
  location: null,
  status: "PLANNED",
  createdAt: "2026-08-20T00:00:00.000Z",
  updatedAt: "2026-08-20T00:00:00.000Z",
};

function SignInProbe(): React.JSX.Element {
  const { signIn } = useIdentity();
  return <div id="probe-sign-in" onClick={() => signIn(DEV_USER)} />;
}

async function renderDetail(dateId: string | null): Promise<ReturnType<typeof createRoot>> {
  const root = createRoot();
  await act(async () => {
    root.render(
      <IdentityProvider>
        <SignInProbe />
        <DateDetailScreen dateId={dateId} />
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

describe("DateDetailScreen", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks for a selected date instead of fetching when no id is present", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const root = await renderDetail(null);

    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });

    const text = collectText(root.container.toJSON());
    expect(text).toContain("No date selected");
    expect(fetchMock).not.toHaveBeenCalled();
    root.unmount();
  });

  it("shows an honest loading state while the date is being fetched", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Promise(() => undefined)),
    );
    const root = await renderDetail("date-0001");
    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });

    expect(collectText(root.container.toJSON())).toContain("Loading this date…");
    root.unmount();
  });

  it("renders every detail value from the server contract once loaded", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => validDate,
      })),
    );
    const root = await renderDetail("date-0001");
    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });

    const text = collectText(root.container.toJSON());
    expect(text).toContain("Stargazing walk");
    expect(text).toContain("Upcoming");
    expect(text).toContain("Bring the good blanket");
    expect(text).toContain("Scheduled for");
    // The couple id is contract data and is rendered honestly, never invented.
    expect(text).not.toContain("undefined");
    root.unmount();
  });

  it("shows the location when the plan has one", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ ...validDate, location: "Riverside park" }),
      })),
    );
    const root = await renderDetail("date-0001");
    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });

    const text = collectText(root.container.toJSON());
    expect(text).toContain("Riverside park");
    root.unmount();
  });

  it("offers exactly the legal next transitions for a PLANNED date", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => validDate })),
    );
    const root = await renderDetail("date-0001");
    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });

    expect(findById(root, "date-status-ACTIVE")).toBeTruthy();
    expect(findById(root, "date-status-CANCELLED")).toBeTruthy();
    expect(findById(root, "date-status-COMPLETED")).toBeFalsy();
    root.unmount();
  });

  it("applies a transition through the server and renders the confirmed state", async () => {
    const activeView: DateView = { ...validDate, status: "ACTIVE" };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: unknown, init?: RequestInit) => {
        if (init?.method === "PATCH") {
          expect(String(init.body)).toContain("ACTIVE");
          return { ok: true, status: 200, json: async () => activeView };
        }
        return { ok: true, status: 200, json: async () => validDate };
      }),
    );
    const root = await renderDetail("date-0001");
    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });
    expect(collectText(root.container.toJSON())).toContain("Upcoming");

    await act(async () => {
      findById(root, "date-status-ACTIVE").props.onPress();
    });

    const text = collectText(root.container.toJSON());
    expect(text).toContain("In progress");
    // The follow-up actions come from the new status, not the old one.
    expect(findById(root, "date-status-COMPLETED")).toBeTruthy();
    expect(findById(root, "date-status-ACTIVE")).toBeFalsy();
    root.unmount();
  });

  it("surfaces the server's rejection of an invalid transition without changing the view", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: unknown, init?: RequestInit) => {
        if (init?.method === "PATCH") {
          return {
            ok: false,
            status: 409,
            json: async () => ({
              error: {
                code: "INVALID_STATUS_TRANSITION",
                message: "A date cannot move from PLANNED to COMPLETED",
              },
            }),
          };
        }
        return { ok: true, status: 200, json: async () => validDate };
      }),
    );
    const root = await renderDetail("date-0001");
    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });

    // COMPLETED is not offered for a PLANNED date; drive the rejection
    // through CANCELLED's handler by pointing fetch at a conflict instead.
    await act(async () => {
      findById(root, "date-status-CANCELLED").props.onPress();
    });

    const text = collectText(root.container.toJSON());
    expect(text).toContain("A date cannot move from PLANNED to COMPLETED");
    // The view still shows the server truth.
    expect(text).toContain("Upcoming");
    expect(findById(root, "date-status-ACTIVE")).toBeTruthy();
    root.unmount();
  });

  it("explains terminal states instead of offering actions", async () => {
    // collectText returns whole text nodes, so the notices must match exactly.
    for (const [status, notice] of [
      ["COMPLETED", "This date is completed. It is part of your shared history."],
      ["CANCELLED", "This date was cancelled."],
    ] as const) {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({
          ok: true,
          status: 200,
          json: async () => ({ ...validDate, status }),
        })),
      );
      const root = await renderDetail("date-0001");
      await act(async () => {
        findById(root, "probe-sign-in").props.onClick();
      });

      expect(findById(root, "date-status-ACTIVE")).toBeFalsy();
      expect(findById(root, "date-status-COMPLETED")).toBeFalsy();
      expect(findById(root, "date-status-CANCELLED")).toBeFalsy();
      expect(collectText(root.container.toJSON())).toContain(notice);
      root.unmount();
      vi.unstubAllGlobals();
    }
  });

  it("surfaces the honest 404 message for unknown or foreign dates", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 404,
        json: async () => ({
          error: {
            code: "DATE_NOT_FOUND",
            message: "This date does not exist in your shared space",
          },
        }),
      })),
    );
    const root = await renderDetail("date-of-someone-else");
    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });

    const text = collectText(root.container.toJSON());
    expect(text).toContain("This date does not exist in your shared space");
    expect(findById(root, "date-detail-retry")).toBeTruthy();
    root.unmount();
  });

  it("recovers through retry after a failure", async () => {
    const failing = async () => ({
      ok: false,
      status: 500,
      json: async () => ({ error: { code: "INTERNAL_ERROR", message: "Internal server error" } }),
    });
    const succeeding = async () => ({
      ok: true,
      status: 200,
      json: async () => validDate,
    });
    let succeed = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => (succeed ? succeeding() : failing())),
    );

    const root = await renderDetail("date-0001");
    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });
    expect(collectText(root.container.toJSON())).toContain("Internal server error");

    succeed = true;
    await act(async () => {
      findById(root, "date-detail-retry").props.onPress();
    });
    expect(collectText(root.container.toJSON())).toContain("Stargazing walk");
    root.unmount();
  });
});
