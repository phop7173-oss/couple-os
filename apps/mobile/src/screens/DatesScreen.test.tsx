import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "test-renderer";

// COUPLE-019-adjacent regression: the dates list must render the
// human-readable status label (dateStatusLabel) with the semantic color
// (dateStatusColor), never the raw wire enum ("PLANNED", …).
import type { DateView } from "@couple-os/shared";
import { dateStatusColor, dateStatusLabel } from "@couple-os/shared";
import { IdentityProvider, useIdentity } from "../lib/identity";
import { CoupleProvider } from "../lib/couple";
import { DatesScreen } from "./DatesScreen";

// The dates list renders each row inside an expo-router <Link>. The node
// test runner cannot parse the expo-router package, so we stub it with a
// pass-through that renders the underlying Pressable child.
vi.mock("expo-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

const DEV_USER = "user-dates-01";

const plannedDate: DateView = {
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

const coupleView = {
  id: "couple-0001",
  partnerA: { id: "user-dates-01" },
  partnerB: { id: "user-bravo-01" },
  status: "ACTIVE",
  createdAt: "2026-08-20T00:00:00.000Z",
  updatedAt: "2026-08-20T00:00:00.000Z",
};

function SignInProbe(): React.JSX.Element {
  const { signIn } = useIdentity();
  return <div id="probe-sign-in" onClick={() => signIn(DEV_USER)} />;
}

function renderDates(): ReturnType<typeof createRoot> {
  const root = createRoot();
  act(() => {
    root.render(
      <IdentityProvider>
        <CoupleProvider>
          <SignInProbe />
          <DatesScreen />
        </CoupleProvider>
      </IdentityProvider>,
    );
  });
  return root;
}

function findById(root: ReturnType<typeof createRoot>, id: string) {
  const matches = root.container.queryAll((instance) => instance.props?.id === id);
  return matches[0];
}

function findByAccessibilityLabel(root: ReturnType<typeof createRoot>, label: string) {
  const matches = root.container.queryAll(
    (instance) => instance.props?.accessibilityLabel === label,
  );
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- test helper returns untyped renderer nodes
function findTextNode(node: unknown, target: string): any {
  if (typeof node === "string") {
    return null;
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findTextNode(child, target);
      if (found) {
        return found;
      }
    }
    return null;
  }
  if (node !== null && typeof node === "object") {
    const children = (node as { children?: unknown[] }).children ?? [];
    if (Array.isArray(children) && children.includes(target)) {
      return node;
    }
    for (const child of children) {
      const found = findTextNode(child, target);
      if (found) {
        return found;
      }
    }
  }
  return null;
}

describe("DatesScreen date status rendering", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders the localized status label and semantic color, not the raw enum", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        const url = typeof input === "string" ? input : input.url;
        if (typeof url === "string" && url.includes("/couple")) {
          return { ok: true, status: 200, json: async () => coupleView };
        }
        if (typeof url === "string" && url.includes("/dates")) {
          return { ok: true, status: 200, json: async () => [plannedDate] };
        }
        return { ok: true, status: 200, json: async () => ({}) };
      }),
    );

    const root = renderDates();
    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    const text = collectText(root.container.toJSON());
    expect(text).toContain(dateStatusLabel.PLANNED);
    expect(text).not.toContain("PLANNED");

    const statusNode = findTextNode(root.container.toJSON(), dateStatusLabel.PLANNED);
    expect(statusNode).toBeTruthy();
    const style = statusNode.props.style;
    const flat = Array.isArray(style) ? Object.assign({}, ...style) : style;
    expect(flat.color).toBe(dateStatusColor.PLANNED);

    root.unmount();
  });

  it("renders a calendar date group header when dates are present", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        const url = typeof input === "string" ? input : input.url;
        if (typeof url === "string" && url.includes("/couple")) {
          return { ok: true, status: 200, json: async () => coupleView };
        }
        if (typeof url === "string" && url.includes("/dates")) {
          return { ok: true, status: 200, json: async () => [plannedDate] };
        }
        return { ok: true, status: 200, json: async () => ({}) };
      }),
    );

    const root = renderDates();
    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    const text = collectText(root.container.toJSON());
    expect(text).toContain("1 date");

    root.unmount();
  });

  it("groups multiple same-day dates under one header", async () => {
    const d1: DateView = {
      ...plannedDate,
      id: "date-group1",
      title: "Morning brunch",
      scheduledFor: "2027-05-05T09:00:00.000Z",
    };
    const d2: DateView = {
      ...plannedDate,
      id: "date-group2",
      title: "Evening walk",
      scheduledFor: "2027-05-05T21:00:00.000Z",
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        const url = typeof input === "string" ? input : input.url;
        if (typeof url === "string" && url.includes("/couple")) {
          return { ok: true, status: 200, json: async () => coupleView };
        }
        if (typeof url === "string" && url.includes("/dates")) {
          return { ok: true, status: 200, json: async () => [d1, d2] };
        }
        return { ok: true, status: 200, json: async () => ({}) };
      }),
    );

    const root = renderDates();
    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    const text = collectText(root.container.toJSON());
    expect(text).toContain("2 dates");
    expect(text).toContain("Morning brunch");
    expect(text).toContain("Evening walk");

    root.unmount();
  });

  it("shows a field-specific error for an impossible date instead of submitting", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        const url = typeof input === "string" ? input : input.url;
        if (typeof url === "string" && url.includes("/couple")) {
          return { ok: true, status: 200, json: async () => coupleView };
        }
        if (typeof url === "string" && url.includes("/dates")) {
          return { ok: true, status: 200, json: async () => [plannedDate] };
        }
        return { ok: true, status: 200, json: async () => ({}) };
      }),
    );

    const root = renderDates();
    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    const titleInput = findById(root, "date-title");
    const monthInput = findByAccessibilityLabel(root, "Month");
    const dayInput = findByAccessibilityLabel(root, "Day");
    expect(monthInput).toBeTruthy();
    expect(dayInput).toBeTruthy();
    act(() => {
      titleInput.props.onChangeText("Winter picnic");
      monthInput.props.onChangeText("2");
      dayInput.props.onChangeText("31");
    });

    const createButton = findById(root, "create-date");
    act(() => {
      createButton.props.onPress();
    });

    const joined = collectText(root.container.toJSON()).join(" ").replace(/\s+/g, " ");
    expect(joined).toContain("February");
    expect(joined).toContain("28");
    // Nothing was posted: an impossible date is blocked locally.
    expect(joined).not.toContain("is on your shared calendar.");

    root.unmount();
  });

  it("shows a per-field title error under the title instead of a bottom-only message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        const url = typeof input === "string" ? input : input.url;
        if (typeof url === "string" && url.includes("/couple")) {
          return { ok: true, status: 200, json: async () => coupleView };
        }
        if (typeof url === "string" && url.includes("/dates")) {
          return { ok: true, status: 200, json: async () => [plannedDate] };
        }
        return { ok: true, status: 200, json: async () => ({}) };
      }),
    );

    const root = renderDates();
    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    // Submitting with an empty title shows an actionable per-field message.
    const createButton = findById(root, "create-date");
    act(() => {
      createButton.props.onPress();
    });

    const joined = collectText(root.container.toJSON()).join(" ").replace(/\s+/g, " ");
    expect(joined).toContain("Please give your date a title.");
    expect(joined).not.toContain("Give the date a title.");
    // Nothing was posted for an empty title.
    const posted = (globalThis.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.filter(
      (call: unknown[]) => (call[1] as { method?: string })?.method === "POST",
    );
    expect(posted).toHaveLength(0);

    root.unmount();
  });

  it("shows a human-readable date preview, never a raw ISO timestamp, while entering a date", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        const url = typeof input === "string" ? input : input.url;
        if (typeof url === "string" && url.includes("/couple")) {
          return { ok: true, status: 200, json: async () => coupleView };
        }
        if (typeof url === "string" && url.includes("/dates")) {
          return { ok: true, status: 200, json: async () => [plannedDate] };
        }
        return { ok: true, status: 200, json: async () => ({}) };
      }),
    );

    const root = renderDates();
    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    const joined = collectText(root.container.toJSON()).join(" ").replace(/\s+/g, " ");
    // A spoken preview like "5 May 2027 · 19:30", never "2027-05-05 19:30".
    expect(joined).toMatch(/\d{1,2} [A-Z][a-z]+ \d{4} · \d{2}:\d{2}/);
    expect(joined).not.toMatch(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/);

    root.unmount();
  });

  it("shows date titles from multiple groups in chronological order", async () => {
    const early: DateView = {
      ...plannedDate,
      id: "date-early",
      title: "January brunch",
      scheduledFor: "2027-01-15T10:00:00.000Z",
    };
    const late: DateView = {
      ...plannedDate,
      id: "date-late",
      title: "December dinner",
      scheduledFor: "2027-12-25T19:00:00.000Z",
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        const url = typeof input === "string" ? input : input.url;
        if (typeof url === "string" && url.includes("/couple")) {
          return { ok: true, status: 200, json: async () => coupleView };
        }
        if (typeof url === "string" && url.includes("/dates")) {
          return { ok: true, status: 200, json: async () => [early, late] };
        }
        return { ok: true, status: 200, json: async () => ({}) };
      }),
    );

    const root = renderDates();
    await act(async () => {
      findById(root, "probe-sign-in").props.onClick();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    const text = collectText(root.container.toJSON());
    const janIdx = text.indexOf("January brunch");
    const decIdx = text.indexOf("December dinner");
    expect(janIdx).toBeGreaterThan(-1);
    expect(decIdx).toBeGreaterThan(-1);
    expect(janIdx).toBeLessThan(decIdx);

    root.unmount();
  });
});
