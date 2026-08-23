import { describe, expect, it } from "vitest";
import { navigationErrorCopy, routeLabel } from "./navigationState";

describe("navigation loading behavior", () => {
  it("derives a readable area label from an Expo Router context key", () => {
    expect(routeLabel("./cinema.tsx")).toBe("cinema");
    expect(routeLabel("./movie-date.tsx")).toBe("movie date");
    expect(routeLabel("(tabs)/index.tsx")).toBe("index");
  });

  it("uses an honest generic label when no route is available", () => {
    expect(routeLabel(undefined)).toBe("this area");
  });
});

describe("navigation error handling", () => {
  it("surfaces the real error message visibly", () => {
    const copy = navigationErrorCopy(new Error("Route failed to load"), "Unknown navigation error.");
    expect(copy.title).toBe("Something went wrong");
    expect(copy.detail).toBe("Route failed to load");
    expect(copy.body).toMatch(/could not be loaded/i);
  });

  it("falls back safely for unknown errors", () => {
    const copy = navigationErrorCopy("not an error", "Unknown navigation error.");
    expect(copy.detail).toBe("Unknown navigation error.");
  });

  it("does not fabricate success when navigation fails", () => {
    const copy = navigationErrorCopy(new Error("boom"), "Unknown navigation error.");
    expect(copy.body).not.toMatch(/success|completed|ready/i);
    expect(copy.retryLabel).toBe("Try again");
  });
});