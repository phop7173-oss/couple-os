import { describe, expect, it } from "vitest";
import { appRoutes, type AppRoutePath } from "./routes";

const expectedDestinations: readonly AppRoutePath[] = [
  "/",
  "/cinema",
  "/dates",
  "/memories",
  "/couple",
  "/settings",
  "/movie-date",
  "/date",
  "/house",
];

describe("Couple OS route names", () => {
  it("defines a stable route for every application destination", () => {
    expect(Object.values(appRoutes).sort()).toEqual([...expectedDestinations].sort());
  });

  it("keeps route names stable (the accepted COUPLE-012 paths)", () => {
    expect(appRoutes.home).toBe("/");
    expect(appRoutes.cinema).toBe("/cinema");
    expect(appRoutes.dates).toBe("/dates");
    expect(appRoutes.memories).toBe("/memories");
    expect(appRoutes.couple).toBe("/couple");
    expect(appRoutes.settings).toBe("/settings");
    expect(appRoutes.movieDate).toBe("/movie-date");
    expect(appRoutes.dateDetails).toBe("/date");
  });

  it("keeps Date details reachable as the Dates child destination", () => {
    expect(appRoutes.dateDetails).toBe("/date");
    expect(appRoutes.dates).toBe("/dates");
  });

  it("uses unique, non-empty, root-anchored path values", () => {
    const values = Object.values(appRoutes);
    expect(new Set(values).size).toBe(values.length);
    for (const route of values) {
      expect(route.length).toBeGreaterThan(0);
      expect(route.startsWith("/")).toBe(true);
    }
  });

  it("keeps Movie Date reachable as the Cinema child destination", () => {
    expect(appRoutes.movieDate).toBe("/movie-date");
    expect(appRoutes.cinema).toBe("/cinema");
  });

  it("is deep-link-ready: every route is a stable slug without dynamic segments", () => {
    for (const route of Object.values(appRoutes)) {
      expect(route).toMatch(/^\/(?:[a-z0-9-]+)?$/);
    }
  });
});
