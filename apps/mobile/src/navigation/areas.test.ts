import { describe, expect, it } from "vitest";
import {
  activeAreaForPath,
  areaRequiresAuth,
  isAreaAvailable,
  normalizePath,
  setupAreas,
  shellAreas,
  tabAreas,
  type ShellAreaId,
} from "./areas";

const allAreaIds: readonly ShellAreaId[] = [
  "home",
  "cinema",
  "dates",
  "memories",
  "couple",
  "settings",
];

describe("Couple OS shell areas", () => {
  it("defines all six top-level areas with unique routes", () => {
    const ids = Object.keys(shellAreas) as ShellAreaId[];
    expect(ids).toHaveLength(6);
    expect(ids).toEqual(allAreaIds);

    const routes = Object.values(shellAreas).map((area) => area.route);
    expect(new Set(routes).size).toBe(routes.length);
    expect(routes).toContain("/");
    expect(routes).toContain("/couple");
    expect(routes).toContain("/cinema");
  });

  it("marks only genuinely implemented areas as available", () => {
    expect(isAreaAvailable("home")).toBe(true);
    expect(isAreaAvailable("cinema")).toBe(true);
    expect(isAreaAvailable("dates")).toBe(true);
    expect(isAreaAvailable("settings")).toBe(true);

    expect(isAreaAvailable("memories")).toBe(false);
    expect(isAreaAvailable("couple")).toBe(false);
  });

  it("treats not-yet-implemented areas as honest setup states", () => {
    expect(setupAreas).toEqual(["memories", "couple"]);
  });

  it("surfaces exactly the five primary areas in the bottom tabs", () => {
    expect(tabAreas).toEqual(["home", "cinema", "dates", "memories", "settings"]);
    expect(tabAreas).not.toContain("couple");
  });

  it("does not fabricate couple, partner, or relationship data in the shell", () => {
    for (const area of Object.values(shellAreas)) {
      const serialized = JSON.stringify(area);
      expect(serialized).not.toMatch(
        /coupleName|partnerUserId|partnerDisplayName|relationshipStatistics|anniversary/i,
      );
    }
  });

  it("keeps the accepted route paths stable (COUPLE-012 preservation)", () => {
    expect(shellAreas.home.route).toBe("/");
    expect(shellAreas.cinema.route).toBe("/cinema");
    expect(shellAreas.dates.route).toBe("/dates");
    expect(shellAreas.memories.route).toBe("/memories");
    expect(shellAreas.couple.route).toBe("/couple");
    expect(shellAreas.settings.route).toBe("/settings");
  });
});

describe("authentication-aware navigation model", () => {
  it("gates only the areas that would present private shared relationship data", () => {
    expect(areaRequiresAuth("couple")).toBe(true);

    expect(areaRequiresAuth("home")).toBe(false);
    expect(areaRequiresAuth("cinema")).toBe(false);
    expect(areaRequiresAuth("dates")).toBe(false);
    expect(areaRequiresAuth("memories")).toBe(false);
    expect(areaRequiresAuth("settings")).toBe(false);
  });
});

describe("active navigation state", () => {
  it("resolves every shell area route to exactly its area", () => {
    for (const area of Object.values(shellAreas)) {
      expect(activeAreaForPath(area.route)).toBe(area.id);
    }
  });

  it("resolves Movie Date to the Cinema area", () => {
    expect(activeAreaForPath("/movie-date")).toBe("cinema");
  });

  it("resolves Date details to the Dates area", () => {
    expect(activeAreaForPath("/date")).toBe("dates");
    expect(activeAreaForPath("/date?id=date-0001")).toBe("dates");
  });

  it("keeps the active area stable regardless of query strings or trailing slashes", () => {
    expect(activeAreaForPath("/cinema?tab=upcoming")).toBe("cinema");
    expect(activeAreaForPath("/couple/")).toBe("couple");
    expect(activeAreaForPath("/")).toBe("home");
  });

  it("returns null for unknown or invalid destinations", () => {
    expect(activeAreaForPath("/nowhere")).toBeNull();
    expect(activeAreaForPath("/movie")).toBeNull();
    expect(activeAreaForPath("")).toBeNull();
  });
});

describe("path normalization", () => {
  it("normalizes the home path to a single slash", () => {
    expect(normalizePath("/")).toBe("/");
    expect(normalizePath("///")).toBe("/");
  });

  it("drops query strings and trailing slashes", () => {
    expect(normalizePath("/cinema?hello=1")).toBe("/cinema");
    expect(normalizePath("/couple/")).toBe("/couple");
  });
});
