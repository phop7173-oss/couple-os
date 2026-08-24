import { afterEach, describe, expect, it, vi } from "vitest";
import type { DateView } from "@couple-os/shared";
import { createDate, fetchDate, fetchMyDates, updateDateStatus } from "./api";

const DEV_USER = "user-alpha-01";

function dateView(overrides: Partial<DateView> = {}): DateView {
  return {
    id: "date-0001",
    coupleId: "couple-0001",
    title: "Anniversary dinner",
    scheduledFor: "2026-12-31T19:30:00.000Z",
    notes: null,
    location: null,
    status: "PLANNED",
    createdAt: "2026-08-20T00:00:00.000Z",
    updatedAt: "2026-08-20T00:00:00.000Z",
    ...overrides,
  };
}

type CapturedRequest = {
  url: string;
  method: string | undefined;
  headers: Record<string, string>;
  body: unknown;
};

function stubFetch(
  handler: (captured: CapturedRequest) => Promise<unknown>,
  options?: { ok?: boolean; status?: number },
): void {
  const ok = options?.ok ?? true;
  const status = options?.status ?? 200;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown, init?: RequestInit) => {
      const captured: CapturedRequest = {
        url: String(url),
        method: init?.method,
        headers: (init?.headers as Record<string, string> | undefined) ?? {},
        body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
      };
      return {
        ok,
        status,
        json: async () => handler(captured),
      };
    }),
  );
}

describe("Dates API client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates a date through POST /dates without ever sending a couple id", async () => {
    stubFetch(async (captured) => {
      expect(captured.method).toBe("POST");
      expect(captured.url).toContain("/dates");
      expect(captured.headers["x-couple-os-dev-user"]).toBe(DEV_USER);
      expect(captured.body).toEqual({
        title: "Anniversary dinner",
        scheduledFor: "2026-12-31T19:30:00.000Z",
        notes: "Corner table",
      });
      return dateView({ notes: "Corner table" });
    });

    const created = await createDate(
      { title: "Anniversary dinner", scheduledFor: "2026-12-31T19:30:00.000Z", notes: "Corner table" },
      DEV_USER,
    );
    expect(created.status).toBe("PLANNED");
    expect(created.notes).toBe("Corner table");
  });

  it("rejects a create response that does not match the shared contract", async () => {
    stubFetch(async () => ({ id: "date-0001", nonsense: true }));
    await expect(createDate({ title: "Dinner", scheduledFor: "2026-12-31T19:30:00.000Z" }, DEV_USER))
      .rejects.toThrow();
  });

  it("surfaces the server error message when creation is rejected", async () => {
    stubFetch(
      async () => ({ error: { code: "NO_COUPLE", message: "You are not part of a couple yet" } }),
      { ok: false, status: 404 },
    );
    await expect(
      createDate({ title: "Dinner", scheduledFor: "2026-12-31T19:30:00.000Z" }, DEV_USER),
    ).rejects.toThrow("not part of a couple");
  });

  it("lists dates through GET /dates and validates every entry against the contract", async () => {
    stubFetch(async (captured) => {
      expect(captured.method).toBe("GET");
      expect(captured.url).toContain("/dates");
      expect(captured.headers["x-couple-os-dev-user"]).toBe(DEV_USER);
      return [dateView(), dateView({ id: "date-0002", title: "Movie night" })];
    });

    const dates = await fetchMyDates(DEV_USER);
    expect(dates.map((date) => date.title)).toEqual(["Anniversary dinner", "Movie night"]);
  });

  it("tolerates an empty list for a couple with no dates yet", async () => {
    stubFetch(async () => []);
    expect(await fetchMyDates(DEV_USER)).toEqual([]);
  });

  it("surfaces the server error message when listing fails", async () => {
    stubFetch(async () => ({ error: { code: "INTERNAL_ERROR", message: "Internal server error" } }), {
      ok: false,
      status: 500,
    });
    await expect(fetchMyDates(DEV_USER)).rejects.toThrow("Internal server error");
  });

  it("fetches one date through GET /dates/:id with the dev identity header", async () => {
    stubFetch(async (captured) => {
      expect(captured.method).toBe("GET");
      expect(captured.url).toContain("/dates/date-0007");
      expect(captured.headers["x-couple-os-dev-user"]).toBe(DEV_USER);
      return dateView({ id: "date-0007", title: "Stargazing walk" });
    });

    const fetched = await fetchDate("date-0007", DEV_USER);
    expect(fetched.id).toBe("date-0007");
    expect(fetched.title).toBe("Stargazing walk");
  });

  it("builds the detail path from the shared route table", async () => {
    stubFetch(async (captured) => {
      expect(captured.url).toContain("/dates/date-0009");
      return dateView({ id: "date-0009" });
    });
    await fetchDate("date-0009", DEV_USER);
  });

  it("surfaces the honest DATE_NOT_FOUND message for unknown or foreign dates", async () => {
    stubFetch(
      async () => ({
        error: {
          code: "DATE_NOT_FOUND",
          message: "This date does not exist in your shared space",
        },
      }),
      { ok: false, status: 404 },
    );
    await expect(fetchDate("date-missing", DEV_USER)).rejects.toThrow(
      "does not exist in your shared space",
    );
  });

  it("rejects a detail response that does not match the shared contract", async () => {
    stubFetch(async () => ({ id: "date-0001", title: 42 }));
    await expect(fetchDate("date-0001", DEV_USER)).rejects.toThrow();
  });

  it("patches a status through PATCH /dates/:id/status with the requested transition", async () => {
    stubFetch(async (captured) => {
      expect(captured.method).toBe("PATCH");
      expect(captured.url).toContain("/dates/date-0011/status");
      expect(captured.headers["x-couple-os-dev-user"]).toBe(DEV_USER);
      expect(captured.body).toEqual({ status: "ACTIVE" });
      return dateView({ id: "date-0011", status: "ACTIVE" });
    });

    const updated = await updateDateStatus("date-0011", DEV_USER, "ACTIVE");
    expect(updated.status).toBe("ACTIVE");
  });

  it("surfaces the server's rejection of an invalid transition honestly", async () => {
    stubFetch(
      async () => ({
        error: {
          code: "INVALID_STATUS_TRANSITION",
          message: "A date cannot move from COMPLETED to ACTIVE",
        },
      }),
      { ok: false, status: 409 },
    );
    await expect(updateDateStatus("date-0001", DEV_USER, "ACTIVE")).rejects.toThrow(
      "cannot move from COMPLETED to ACTIVE",
    );
  });

  it("rejects a status response that does not match the shared contract", async () => {
    stubFetch(async () => ({ id: "date-0001", status: "STARTED" }));
    await expect(updateDateStatus("date-0001", DEV_USER, "ACTIVE")).rejects.toThrow();
  });

  it("surfaces DATE_NOT_FOUND when transitioning a foreign date", async () => {
    stubFetch(
      async () => ({
        error: {
          code: "DATE_NOT_FOUND",
          message: "This date does not exist in your shared space",
        },
      }),
      { ok: false, status: 404 },
    );
    await expect(updateDateStatus("foreign-id", DEV_USER, "CANCELLED")).rejects.toThrow(
      "does not exist in your shared space",
    );
  });
});
