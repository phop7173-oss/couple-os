import { afterEach, describe, expect, it, vi } from "vitest";
import type { CoupleView } from "@couple-os/shared";
import { createCouple, fetchMyCouple } from "./api";

const DEV_USER = "user-alpha-01";

const validView: CoupleView = {
  id: "couple-0001",
  partnerA: { id: "user-alpha-01" },
  partnerB: { id: "user-bravo-01" },
  createdAt: "2026-08-20T00:00:00.000Z",
  updatedAt: "2026-08-20T00:00:00.000Z",
};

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

describe("Couple API client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resolves the couple through GET /couple with the dev identity header", async () => {
    stubFetch(async (captured) => {
      expect(captured.method).toBe("GET");
      expect(captured.url).toContain("/couple");
      expect(captured.headers["x-couple-os-dev-user"]).toBe(DEV_USER);
      return validView;
    });

    const couple = await fetchMyCouple(DEV_USER);
    expect(couple?.id).toBe("couple-0001");
    expect(couple?.partnerA.id).toBe(DEV_USER);
  });

  it("returns null when the server reports the honest NO_COUPLE state", async () => {
    stubFetch(
      async () => ({ error: { code: "NO_COUPLE", message: "You are not part of a couple yet" } }),
      { ok: false, status: 404 },
    );

    expect(await fetchMyCouple(DEV_USER)).toBeNull();
  });

  it("surfaces the server error message for other failures", async () => {
    stubFetch(
      async () => ({ error: { code: "INTERNAL_ERROR", message: "Internal server error" } }),
      { ok: false, status: 500 },
    );

    await expect(fetchMyCouple(DEV_USER)).rejects.toThrow("Internal server error");
  });

  it("throws when the response does not match the shared contract", async () => {
    stubFetch(async () => ({ nonsense: true }));

    await expect(fetchMyCouple(DEV_USER)).rejects.toThrow();
  });

  it("establishes a couple through POST /couples", async () => {
    stubFetch(async (captured) => {
      expect(captured.method).toBe("POST");
      expect(captured.url).toContain("/couples");
      expect(captured.headers["x-couple-os-dev-user"]).toBe(DEV_USER);
      expect(captured.body).toEqual({
        partnerAId: "user-alpha-01",
        partnerBId: "user-bravo-01",
      });
      return validView;
    });

    const couple = await createCouple(
      { partnerAId: "user-alpha-01", partnerBId: "user-bravo-01" },
      DEV_USER,
    );
    expect(couple.id).toBe("couple-0001");
  });

  it("surfaces a server rejection when establishing a couple", async () => {
    stubFetch(
      async () => ({ error: { code: "COUPLE_EXISTS", message: "You are already part of a couple" } }),
      { ok: false, status: 409 },
    );

    await expect(
      createCouple({ partnerAId: "user-alpha-01", partnerBId: "user-bravo-01" }, DEV_USER),
    ).rejects.toThrow("You are already part of a couple");
  });
});