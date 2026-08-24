import { appRoutes } from "./routes";

/**
 * The Couple OS application shell information architecture.
 *
 * This module is the single source of truth for the six top-level areas of
 * Couple OS (Home, Cinema, Dates, Memories, Couple, Settings): which areas
 * exist, what they are for, where they live in navigation, whether they are
 * actually implemented yet, and whether they are behind the authentication
 * boundary.
 *
 * Areas that are not implemented yet must render an honest setup/empty state
 * instead of pretending to have production functionality. `status` drives
 * that decision so screens never independently invent functionality.
 *
 * Route paths come from the stable route table in `./routes` so navigation
 * naming stays deep-link-ready.
 */
export type ShellAreaId = "home" | "cinema" | "dates" | "memories" | "couple" | "settings";

export type ShellAreaStatus = "available" | "setup";

export interface ShellArea {
  id: ShellAreaId;
  title: string;
  eyebrow: string;
  description: string;
  status: ShellAreaStatus;
  route: string;
  /**
   * Whether the area renders private shared relationship data and therefore
   * sits behind the authentication-aware navigation boundary.
   *
   * In the current development shell the dev identity is established inside
   * the Movie Date flow, so Cinema (and its Movie Date destination) must stay
   * reachable: that is where the user signs in. The Couple area is the only
   * area that would present shared relationship identity, so it is the only
   * gated area today. Real room-level authorization always remains enforced
   * server-side.
   */
  requiresAuth: boolean;
}

export const shellAreas = {
  home: {
    id: "home",
    title: "Home",
    eyebrow: "COUPLE OS",
    description: "Your private shared space for the two of you.",
    status: "available",
    route: appRoutes.home,
    requiresAuth: false,
  },
  cinema: {
    id: "cinema",
    title: "Cinema",
    eyebrow: "CINEMA",
    description: "Movie Date — prepare together and start watching at the same time.",
    status: "available",
    route: appRoutes.cinema,
    requiresAuth: false,
  },
  dates: {
    id: "dates",
    title: "Dates",
    eyebrow: "DATES",
    description: "Your shared plans — create dates together and revisit their details.",
    status: "available",
    route: appRoutes.dates,
    requiresAuth: false,
  },
  memories: {
    id: "memories",
    title: "Memories",
    eyebrow: "MEMORIES",
    description: "Keep your meaningful shared experiences. Coming in a future update.",
    status: "setup",
    route: appRoutes.memories,
    requiresAuth: false,
  },
  couple: {
    id: "couple",
    title: "Couple",
    eyebrow: "COUPLE",
    description: "Your shared relationship identity. Being set up in a future update.",
    status: "setup",
    route: appRoutes.couple,
    requiresAuth: true,
  },
  settings: {
    id: "settings",
    title: "Settings",
    eyebrow: "SETTINGS",
    description: "Application and account settings.",
    status: "available",
    route: appRoutes.settings,
    requiresAuth: false,
  },
} as const satisfies Record<ShellAreaId, ShellArea>;

export type ShellAreaMap = typeof shellAreas;

/** The areas surfaced in the bottom tab bar, in display order. */
export const tabAreas = ["home", "cinema", "dates", "memories", "settings"] as const;

export type TabAreaId = (typeof tabAreas)[number];

/** Areas that are not implemented yet and must render honest setup states. */
export const setupAreas: ReadonlyArray<ShellAreaId> = ["memories", "couple"] as const;

export function isAreaAvailable(area: ShellAreaId): boolean {
  return shellAreas[area].status === "available";
}

/** Whether an area is behind the authentication-aware navigation boundary. */
export function areaRequiresAuth(area: ShellAreaId): boolean {
  return shellAreas[area].requiresAuth;
}

/** Normalizes a navigator pathname: drops the query string and trailing slashes. */
export function normalizePath(path: string): string {
  const withoutQuery = path.split("?")[0];
  if (withoutQuery === "") {
    return "";
  }
  const trimmed = withoutQuery.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

/**
 * Resolves which shell area is active for a given route path.
 *
 * This is the active-navigation-state mapping: every application route belongs
 * to exactly one area (or none when the path is invalid). `/movie-date` lives
 * inside Cinema, matching the product information architecture.
 */
export function activeAreaForPath(path: string): ShellAreaId | null {
  const normalized = normalizePath(path);
  if (normalized === appRoutes.movieDate) {
    return "cinema";
  }
  if (normalized === appRoutes.dateDetails) {
    return "dates";
  }
  for (const area of Object.values(shellAreas)) {
    if (area.route === normalized) {
      return area.id;
    }
  }
  return null;
}