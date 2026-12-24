/**
 * Stable, deep-link-ready route names for Couple OS.
 *
 * Every application destination has exactly one canonical route path defined
 * here. Screens, quick actions, the not-found screen, and tests consume these
 * constants instead of inventing path strings, so route naming stays stable
 * and deep-link-ready (the paths map one-to-one to the Expo Router file
 * layout, which already registers them with the `coupleos://` scheme).
 *
 *   home        → app/(tabs)/index.tsx      Home / Dashboard
 *   cinema      → app/(tabs)/cinema.tsx     Cinema
 *   dates       → app/(tabs)/dates.tsx      Dates
 *   memories    → app/(tabs)/memories.tsx   Memories
 *   couple      → app/couple.tsx            Couple
 *   house       → app/house.tsx             House (3D, integration M1)
 *   settings    → app/(tabs)/settings.tsx   Settings
 *   movie-date  → app/movie-date.tsx        Movie Date (inside Cinema)
 *   dateDetails → app/date.tsx              Date details (inside Dates)
 */
export const appRoutes = {
  home: "/",
  cinema: "/cinema",
  dates: "/dates",
  memories: "/memories",
  couple: "/couple",
  house: "/house",
  settings: "/settings",
  movieDate: "/movie-date",
  dateDetails: "/date",
} as const;

export type AppRoutePath = (typeof appRoutes)[keyof typeof appRoutes];
