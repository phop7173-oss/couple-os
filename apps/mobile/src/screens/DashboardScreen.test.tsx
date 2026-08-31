import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "test-renderer";
import type { DateView } from "@couple-os/shared";
import { dateStatusLabel } from "@couple-os/shared";
import { IdentityProvider, useIdentity } from "../lib/identity";
import { CoupleProvider } from "../lib/couple";
import { DashboardScreen } from "./DashboardScreen";

vi.mock("expo-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

// QuickAction renders @expo/vector-icons Ionicons, which cannot load in the
// node test runner; stub it with a pass-through element.
vi.mock("@expo/vector-icons", () => ({
  Ionicons: ({ name }: { name: string }) => <div data-testid={`icon-${name}`} />,
}));

const DEV_USER = "user-home-01";

const coupleView = {
  id: "couple-home-001",
  partnerA: { id: "user-home-01" },
  partnerB: { id: "user-bravo-01" },
  status: "ACTIVE",
  createdAt: "2026-08-20T00:00:00.000Z",
  updatedAt: "2026-08-20T00:00:00.000Z",
};

const plannedDate: DateView = {
  id: "date-home-0001",
  coupleId: "couple-home-001",
  title: "Stargazing walk",
  scheduledFor: "2027-05-05T21:30:00.000Z",
  notes: null,
  location: null,
  status: "PLANNED",
  createdAt: "2026-08-20T00:00:00.000Z",
  updatedAt: "2026-08-20T00:00:00.000Z",
};

const movieDateView = {
  id: "movie-home-001",
  name: "Movie Night",
  partnerA: { id: "user-home-01", ready: false },
  partnerB: { id: "user-bravo-01", ready: false },
  status: "PENDING",
  canStart: false,
  createdAt: "2026-08-20T00:00:00.000Z",
  updatedAt: "2026-08-20T00:00:00.000Z",
};

const healthResponse = {
  app: "couple-os",
  version: "0.1.0",
  uptimeSeconds: 1,
  timestamp: "2026-08-20T00:00:00.000Z",
  database: "ok",
};

function SignInProbe(): React.JSX.Element {
  const { signIn } = useIdentity();
  return <div id="probe-sign-in" onClick={() => signIn(DEV_USER)} />;
}

function renderDashboard(): ReturnType<typeof createRoot> {
  const root = createRoot();
  act(() => {
    root.render(
      <IdentityProvider>
        <CoupleProvider>
          <SignInProbe />
          <DashboardScreen />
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

function stubFetch(overrides: {
  dates?: DateView[];
  movieDates?: unknown[];
  noCouple?: boolean;
} = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo) => {
      const url = typeof input === "string" ? input : input.url;
      if (typeof url === "string" && url.includes("/health")) {
        return { ok: true, status: 200, json: async () => healthResponse };
      }
      if (typeof url === "string" && url.includes("/couple")) {
        if (overrides.noCouple === true) {
          return { ok: false, status: 404, json: async () => ({}) };
        }
        return { ok: true, status: 200, json: async () => coupleView };
      }
      if (typeof url === "string" && url.includes("/dates")) {
        return { ok: true, status: 200, json: async () => overrides.dates ?? [] };
      }
      if (typeof url === "string" && url.includes("/movie-dates")) {
        return { ok: true, status: 200, json: async () => overrides.movieDates ?? [] };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    }),
  );
}

async function settle(root: ReturnType<typeof createRoot>): Promise<void> {
  await act(async () => {
    findById(root, "probe-sign-in").props.onClick();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

describe("DashboardScreen shared-space state", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the couple state and partner identity when connected", async () => {
    stubFetch();
    const root = renderDashboard();
    await settle(root);

    const joined = collectText(root.container.toJSON()).join(" ").replace(/\s+/g, " ");
    expect(joined).toContain("You and user-bravo-01");
    expect(joined).toContain("Couple code couple-home-001");

    root.unmount();
  });

  it("surfaces an upcoming date title and status when a date exists", async () => {
    stubFetch({ dates: [plannedDate] });
    const root = renderDashboard();
    await settle(root);

    const joined = collectText(root.container.toJSON()).join(" ").replace(/\s+/g, " ");
    expect(joined).toContain("Stargazing walk");
    expect(joined).toContain(dateStatusLabel.PLANNED);

    root.unmount();
  });

  it("surfaces a Movie Date name and id when one exists", async () => {
    stubFetch({ movieDates: [movieDateView] });
    const root = renderDashboard();
    await settle(root);

    const joined = collectText(root.container.toJSON()).join(" ").replace(/\s+/g, " ");
    expect(joined).toContain("Movie Night");
    expect(joined).toContain("movie-home-001");

    root.unmount();
  });

  it("shows an actionable empty state when no couple exists", async () => {
    stubFetch({ noCouple: true });
    const root = renderDashboard();
    await settle(root);

    const joined = collectText(root.container.toJSON()).join(" ").replace(/\s+/g, " ");
    expect(joined).toContain("Connect your couple to plan dates");
    expect(joined).toContain("Connect your couple");

    root.unmount();
  });

  it("shows an actionable empty state when no dates exist", async () => {
    stubFetch({ dates: [] });
    const root = renderDashboard();
    await settle(root);

    const joined = collectText(root.container.toJSON()).join(" ").replace(/\s+/g, " ");
    expect(joined).toContain("No dates planned yet");
    expect(joined).toContain("Plan a date");

    root.unmount();
  });
});
