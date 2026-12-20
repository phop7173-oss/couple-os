import {
  coupleViewSchema,
  createInviteResponseSchema,
  deviceListSchema,
  deviceViewSchema,
  userProfileSchema,
  type CreateInviteResponse,
  type DeviceList,
  type DeviceView,
  type RegisterDeviceBody,
  type UpdateProfileBody,
  type UserProfile,
  dateListSchema,
  dateViewSchema,
  healthResponseSchema,
  movieDateListSchema,
  movieDateViewSchema,
  type CoupleView,
  type DateList,
  type DateStatus,
  type DateView,
  type MovieDateList,
  type MovieDateView,
} from "@couple-os/shared";
import {
  httpRoutes,
  registerPushTokenResponseSchema,
  revokePushTokenResponseSchema,
  type CreateCoupleBody,
  type RegisterPushTokenBody,
  type RegisterPushTokenResponse,
  type RevokePushTokenResponse,
  type CreateDateBody,
  type CreateMovieDateBody,
} from "@couple-os/contracts";
import { apiUrl, devAuthEnabled } from "./config";
import { getAccessToken } from "./session";
/**
 * Typed API client for the Couple OS backend. URLs and response schemas
 * come from the shared @couple-os/contracts route table, so the mobile
 * client cannot silently drift from the server routes.
 *
 * The development identity header is only sent when dev auth is enabled
 * (`EXPO_PUBLIC_DEV_AUTH_ENABLED`); the server in turn only honors it when
 * `DEV_AUTH_ENABLED=true` and no managed-auth provider is configured.
 */
const DEV_USER_HEADER = "x-couple-os-dev-user";

/**
 * Auth headers for one request: a provider bearer token when signed in
 * through the managed provider, otherwise the dev identity header in dev
 * mode only. The server ignores the dev header whenever a provider is
 * configured, and refuses dev auth in production.
 */
export function authHeaders(devUser: string): Record<string, string> {
  const token = getAccessToken();
  if (token !== null && token !== "") {
    return { authorization: `Bearer ${token}` };
  }
  return devAuthEnabled ? { [DEV_USER_HEADER]: devUser } : {};
}

export async function fetchHealth(): Promise<import("@couple-os/shared").HealthResponse> {
  const route = httpRoutes.health;
  const response = await fetch(`${apiUrl}${route.path}`);
  if (!response.ok) {
    throw new Error(`Backend responded with HTTP ${response.status}`);
  }
  const payload: unknown = await response.json();
  return healthResponseSchema.parse(payload);
}

export function movieDatePath(id: string): string {
  return httpRoutes.getMovieDate.path.replace(":id", encodeURIComponent(id));
}

async function movieDateRequest<T>(
  path: string,
  init: RequestInit,
  devUser: string,
): Promise<T> {
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string> | undefined),
  };
  Object.assign(headers, authHeaders(devUser));
  const response = await fetch(`${apiUrl}${path}`, {
    ...init,
    headers,
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response));
  }
  const payload: unknown = await response.json();
  return movieDateViewSchema.parse(payload) as T;
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: string } };
    if (typeof body.error?.message === "string") {
      return body.error.message;
    }
  } catch {
    // non-JSON error body; fall through to the status message
  }
  return `Backend responded with HTTP ${response.status}`;
}

export async function createMovieDate(
  body: CreateMovieDateBody,
  devUser: string,
): Promise<MovieDateView> {
  return movieDateRequest<MovieDateView>(
    httpRoutes.createMovieDate.path,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    devUser,
  );
}

export async function fetchMovieDate(id: string, devUser: string): Promise<MovieDateView> {
  return movieDateRequest<MovieDateView>(movieDatePath(id), { method: "GET" }, devUser);
}

/**
 * Lists the authenticated user's couple Movie Dates (both partners' shared
 * spaces), ordered by creation. The server resolves the couple from
 * membership; a user without a couple receives the honest NO_COUPLE 404,
 * which this helper surfaces as `null`.
 */
export async function fetchMyMovieDates(devUser: string): Promise<MovieDateList | null> {
  const headers: Record<string, string> = {};
  Object.assign(headers, authHeaders(devUser));
  const response = await fetch(`${apiUrl}${httpRoutes.listMovieDates.path}`, {
    method: "GET",
    headers,
  });
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(await errorMessage(response));
  }
  const payload: unknown = await response.json();
  return movieDateListSchema.parse(payload);
}

export async function setMovieDateReadiness(
  id: string,
  devUser: string,
  ready: boolean,
): Promise<MovieDateView> {
  return movieDateRequest<MovieDateView>(
    `${movieDatePath(id)}/readiness`,
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ready }),
    },
    devUser,
  );
}

/**
 * Sets the FIXED media source for a Movie Date (creator-only, once). Only
 * safe metadata (identity fingerprint, filename, mimeType, duration, size)
 * is sent; never movie bytes, a local path, or a private URI.
 */
export async function setMovieDateMedia(
  id: string,
  devUser: string,
  media: import("@couple-os/shared").MediaSource,
): Promise<MovieDateView> {
  return movieDateRequest<MovieDateView>(
    `${movieDatePath(id)}/media`,
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(media),
    },
    devUser,
  );
}

export async function startMovieDate(id: string, devUser: string): Promise<MovieDateView> {
  return movieDateRequest<MovieDateView>(
    `${movieDatePath(id)}/start`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    },
    devUser,
  );
}

/**
 * Resolves the authenticated user's couple from their membership. Returns
 * `null` when the user is not part of a couple yet (the server's honest 404
 * "NO_COUPLE" state), and throws for every other failure. The couple is
 * always resolved from the user's membership — never from a couple id.
 */
export async function fetchMyCouple(devUser: string): Promise<CoupleView | null> {
  const headers: Record<string, string> = {};
  Object.assign(headers, authHeaders(devUser));
  const response = await fetch(`${apiUrl}${httpRoutes.getMyCouple.path}`, { method: "GET", headers });
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(await errorMessage(response));
  }
  const payload: unknown = await response.json();
  return coupleViewSchema.parse(payload);
}

/** Establishes a couple for the authenticated user; the partner must still accept membership. */
export async function createCouple(body: CreateCoupleBody, devUser: string): Promise<CoupleView> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  Object.assign(headers, authHeaders(devUser));
  const response = await fetch(`${apiUrl}${httpRoutes.createCouple.path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response));
  }
  const payload: unknown = await response.json();
  return coupleViewSchema.parse(payload);
}

/**
 * Accepts the authenticated user's own pending couple membership. The server
 * resolves the couple from identity — no couple id is ever sent.
 */
export async function joinCouple(devUser: string): Promise<CoupleView> {
  const headers: Record<string, string> = {};
  Object.assign(headers, authHeaders(devUser));
  const response = await fetch(`${apiUrl}${httpRoutes.joinCouple.path}`, {
    method: "POST",
    headers,
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response));
  }
  const payload: unknown = await response.json();
  return coupleViewSchema.parse(payload);
}

/**
 * Leaves (dissolves) the authenticated user's couple. Both partners return
 * to the no-couple state.
 */
export async function leaveCouple(devUser: string): Promise<void> {
  const headers: Record<string, string> = {};
  Object.assign(headers, authHeaders(devUser));
  const response = await fetch(`${apiUrl}${httpRoutes.leaveCouple.path}`, {
    method: "POST",
    headers,
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response));
  }
}

async function dateRequest(path: string, init: RequestInit, devUser: string): Promise<Response> {
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string> | undefined),
  };
  Object.assign(headers, authHeaders(devUser));
  const response = await fetch(`${apiUrl}${path}`, { ...init, headers });
  if (!response.ok) {
    throw new Error(await errorMessage(response));
  }
  return response;
}

/**
 * Creates a shared date for the authenticated user's couple. The server
 * resolves the owning couple from membership; the client never sends a
 * couple id.
 */
export async function createDate(body: CreateDateBody, devUser: string): Promise<DateView> {
  const response = await dateRequest(
    httpRoutes.createDate.path,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    devUser,
  );
  const payload: unknown = await response.json();
  return dateViewSchema.parse(payload);
}

/** Lists the authenticated user's couple dates from the server. */
export async function fetchMyDates(devUser: string): Promise<DateList> {
  const response = await dateRequest(httpRoutes.listDates.path, { method: "GET" }, devUser);
  const payload: unknown = await response.json();
  return dateListSchema.parse(payload);
}

export function datePath(id: string): string {
  return httpRoutes.getDate.path.replace(":id", encodeURIComponent(id));
}

/**
 * Fetches one shared date of the authenticated user's couple. The server
 * resolves ownership from membership; unknown and foreign dates both arrive
 * as the same honest 404.
 */
export async function fetchDate(id: string, devUser: string): Promise<DateView> {
  const response = await dateRequest(datePath(id), { method: "GET" }, devUser);
  const payload: unknown = await response.json();
  return dateViewSchema.parse(payload);
}

/**
 * Requests one server-validated status transition for a shared date. The
 * server decides whether the transition is legal; this client only sends the
 * requested status and surfaces any rejection honestly.
 */
export async function updateDateStatus(
  id: string,
  devUser: string,
  status: DateStatus,
): Promise<DateView> {
  const response = await dateRequest(
    httpRoutes.updateDateStatus.path.replace(":id", encodeURIComponent(id)),
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    },
    devUser,
  );
  const payload: unknown = await response.json();
  return dateViewSchema.parse(payload);
}
// --- Milestone 1 connection core -------------------------------------------

async function connectionRequest<T>(
  path: string,
  init: RequestInit,
  devUser: string,
  parse: (payload: unknown) => T,
): Promise<T> {
  const response = await fetch(`${apiUrl}${path}`, {
    ...init,
    headers: {
      ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
      ...authHeaders(devUser),
    },
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response));
  }
  return parse(await response.json());
}

export function fetchMe(devUser: string): Promise<UserProfile> {
  return connectionRequest(httpRoutes.getMe.path, { method: "GET" }, devUser, (payload) =>
    userProfileSchema.parse(payload),
  );
}

export function updateProfile(body: UpdateProfileBody, devUser: string): Promise<UserProfile> {
  return connectionRequest(
    httpRoutes.updateProfile.path,
    { method: "PATCH", body: JSON.stringify(body) },
    devUser,
    (payload) => userProfileSchema.parse(payload),
  );
}

export function registerDevice(body: RegisterDeviceBody, devUser: string): Promise<DeviceView> {
  return connectionRequest(
    httpRoutes.registerDevice.path,
    { method: "POST", body: JSON.stringify(body) },
    devUser,
    (payload) => deviceViewSchema.parse(payload),
  );
}

export function listDevices(devUser: string): Promise<DeviceList> {
  return connectionRequest(httpRoutes.listDevices.path, { method: "GET" }, devUser, (payload) =>
    deviceListSchema.parse(payload),
  );
}

export function revokeDevice(deviceId: string, devUser: string): Promise<DeviceView> {
  return connectionRequest(
    httpRoutes.revokeDevice.path.replace(":id", encodeURIComponent(deviceId)),
    { method: "DELETE" },
    devUser,
    (payload) => deviceViewSchema.parse(payload),
  );
}

/** Creates a single-use pairing invite; the code is shown once. */
export function createInvite(devUser: string): Promise<CreateInviteResponse> {
  return connectionRequest(httpRoutes.createInvite.path, { method: "POST" }, devUser, (payload) =>
    createInviteResponseSchema.parse(payload),
  );
}

/** Accepts a partner's invite code/link, creating the ACTIVE couple. */
export function acceptInvite(code: string, devUser: string): Promise<CoupleView> {
  return connectionRequest(
    httpRoutes.acceptInvite.path,
    { method: "POST", body: JSON.stringify({ code }) },
    devUser,
    (payload) => coupleViewSchema.parse(payload),
  );
}

/** Disconnects the couple; both partners lose shared access immediately. */
export async function disconnectCouple(devUser: string): Promise<void> {
  await connectionRequest(httpRoutes.disconnectCouple.path, { method: "POST" }, devUser, () => null);
}

/** Registers an Expo push token for the signed-in user (Milestone 2). */
export function registerPushToken(
  body: RegisterPushTokenBody,
  devUser: string,
): Promise<RegisterPushTokenResponse> {
  return connectionRequest(
    httpRoutes.registerPushToken.path,
    { method: "POST", body: JSON.stringify(body) },
    devUser,
    (payload) => registerPushTokenResponseSchema.parse(payload),
  );
}

/** Revokes one of the signed-in user's push tokens (Milestone 2). */
export function revokePushToken(
  token: string,
  devUser: string,
): Promise<RevokePushTokenResponse> {
  return connectionRequest(
    httpRoutes.revokePushToken.path,
    { method: "DELETE", body: JSON.stringify({ token }) },
    devUser,
    (payload) => revokePushTokenResponseSchema.parse(payload),
  );
}
