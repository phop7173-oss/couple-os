import { afterEach, describe, expect, it, vi } from "vitest";
import type { MovieDateView } from "@couple-os/shared";
import {
  createMovieDate,
  fetchMovieDate,
  setMovieDateReadiness,
  startMovieDate,
} from "./api";

const DEV_USER = "user-alpha-01";

const validView: MovieDateView = {
  id: "movie-date-0001",
  name: "Movie Night",
  partnerA: { id: "user-alpha-01", ready: false },
  partnerB: { id: "user-bravo-01", ready: false },
  status: "PENDING",
  canStart: false,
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

describe("Movie Date API client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates a Movie Date with the dev identity header", async () => {
    stubFetch(async (captured) => {
      expect(captured.method).toBe("POST");
      expect(captured.url).toContain("/movie-dates");
      expect(captured.headers["x-couple-os-dev-user"]).toBe(DEV_USER);
      expect(captured.body).toEqual({
        name: "Movie Night",
        partnerAId: "user-alpha-01",
        partnerBId: "user-bravo-01",
      });
      return validView;
    });

    const view = await createMovieDate(
      { name: "Movie Night", partnerAId: "user-alpha-01", partnerBId: "user-bravo-01" },
      DEV_USER,
    );
    expect(view.id).toBe(validView.id);
  });

  it("fetches a Movie Date by id", async () => {
    stubFetch(async (captured) => {
      expect(captured.method).toBe("GET");
      expect(captured.url).toContain("/movie-dates/movie-date-0001");
      expect(captured.headers["x-couple-os-dev-user"]).toBe(DEV_USER);
      return validView;
    });

    const view = await fetchMovieDate("movie-date-0001", DEV_USER);
    expect(view.status).toBe("PENDING");
  });

  it("sends readiness changes as PATCH with a ready body", async () => {
    stubFetch(async (captured) => {
      expect(captured.method).toBe("PATCH");
      expect(captured.url).toContain("/movie-dates/movie-date-0001/readiness");
      expect(captured.body).toEqual({ ready: true });
      return { ...validView, partnerA: { ...validView.partnerA, ready: true } };
    });

    const view = await setMovieDateReadiness("movie-date-0001", DEV_USER, true);
    expect(view.partnerA.ready).toBe(true);
  });

  it("starts a Movie Date", async () => {
    stubFetch(async (captured) => {
      expect(captured.method).toBe("POST");
      expect(captured.url).toContain("/movie-dates/movie-date-0001/start");
      return { ...validView, status: "STARTED", canStart: false };
    });

    const view = await startMovieDate("movie-date-0001", DEV_USER);
    expect(view.status).toBe("STARTED");
  });

  it("surfaces the server error message on failure", async () => {
    stubFetch(
      async () => ({ error: { code: "FORBIDDEN", message: "Not a member of this Movie Date" } }),
      { ok: false, status: 403 },
    );

    await expect(fetchMovieDate("movie-date-0001", DEV_USER)).rejects.toThrow(
      "Not a member of this Movie Date",
    );
  });

  it("throws when the response does not match the shared contract", async () => {
    stubFetch(async () => ({ nonsense: true }));

    await expect(fetchMovieDate("movie-date-0001", DEV_USER)).rejects.toThrow();
  });
});