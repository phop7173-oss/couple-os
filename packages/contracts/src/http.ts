import type { ZodType } from "zod";
import { z } from "zod";
import {
  coupleViewSchema,
  dateListSchema,
  dateStatusSchema,
  dateViewSchema,
  healthResponseSchema,
  idSchema,
  isoTimestampSchema,
  mediaSourceSchema,
  movieDateListSchema,
  movieDateViewSchema,
  acceptInviteBodySchema,
  createInviteResponseSchema,
  deviceListSchema,
  devicePlatformSchema,
  deviceViewSchema,
  registerDeviceBodySchema,
  updateProfileBodySchema,
  userProfileSchema,
} from "@couple-os/shared";

export interface HttpRouteDef {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  response: ZodType;
  body?: ZodType;
}

/**
 * Creates a Movie Date for the authenticated user's couple. The two partners
 * are never part of the body: the server resolves them from the caller's
 * couple membership, so a client can never create a Movie Date for people it
 * does not share a couple with.
 */
export const createMovieDateBodySchema = z.object({
  name: z.string().min(1).max(120),
});

export type CreateMovieDateBody = z.infer<typeof createMovieDateBodySchema>;

export const setMovieDateReadinessBodySchema = z.object({
  ready: z.boolean(),
});

export type SetMovieDateReadinessBody = z.infer<typeof setMovieDateReadinessBodySchema>;

/**
 * Sets the FIXED media source for a Movie Date (creator-only, once). Only
 * SAFE metadata is sent — the media identity/fingerprint, display filename,
 * MIME type, duration and size. The body must NOT contain movie bytes, a
 * local filesystem path, or a private local URI; the server rejects those.
 */
export const setMovieDateMediaBodySchema = mediaSourceSchema;

export type SetMovieDateMediaBody = z.infer<typeof setMovieDateMediaBodySchema>;

/**
 * Establishes a couple and requests membership for the two partners. The
 * caller must be one of the two partners; the server never accepts a
 * client-supplied couple id as proof of membership. The caller's own
 * membership is confirmed immediately, the other partner must accept
 * (join) before the couple becomes ACTIVE — no client can bind a
 * non-consenting user into an active couple.
 */
export const createCoupleBodySchema = z
  .object({
    partnerAId: idSchema,
    partnerBId: idSchema,
  })
  .refine((body) => body.partnerAId !== body.partnerBId, {
    message: "A couple requires two different partners",
  });

export type CreateCoupleBody = z.infer<typeof createCoupleBodySchema>;

/**
 * Accepts the authenticated user's own pending couple membership. There is
 * no body and no couple id: the server resolves the target couple from the
 * authenticated identity, so a user can only ever accept their own
 * membership.
 */
export const joinCoupleResponseSchema = coupleViewSchema;

/**
 * Leaves (dissolves) the authenticated user's couple. There is no body and
 * no couple id: the server resolves the couple from membership. Both
 * partners return to the "no couple" state.
 */
export const leaveCoupleResponseSchema = z.object({
  left: z.literal(true),
});

export type LeaveCoupleResponse = z.infer<typeof leaveCoupleResponseSchema>;

/** Milestone 1 connection-core bodies/responses (shared schemas). */
export {
  acceptInviteBodySchema,
  createInviteResponseSchema,
  registerDeviceBodySchema,
  updateProfileBodySchema,
};
export type {
  AcceptInviteBody,
  CreateInviteResponse,
  RegisterDeviceBody,
  UpdateProfileBody,
} from "@couple-os/shared";

/**
 * Creates a shared date for the authenticated user's couple. The couple is
 * never part of the body: the server resolves it from membership, so a
 * client can never create a date for a couple it does not belong to.
 */
export const createDateBodySchema = z.object({
  title: z.string().min(1).max(120),
  scheduledFor: isoTimestampSchema,
  notes: z.string().max(1000).optional(),
  location: z.string().min(1).max(200).optional(),
});

export type CreateDateBody = z.infer<typeof createDateBodySchema>;

/**
 * Requests one explicit status transition for a shared date. The value must
 * be a known status (anything else is rejected by schema validation before
 * the server considers the request); whether the transition itself is legal
 * from the date's current status is decided server-side only.
 */
export const updateDateStatusBodySchema = z.object({
  status: dateStatusSchema,
});

export type UpdateDateStatusBody = z.infer<typeof updateDateStatusBodySchema>;

/**
 * Milestone 2 push registration. The token is an Expo push token issued to
 * one installation; registering it binds it to the authenticated user (and
 * optionally one of their registered devices, validated server-side).
 * Re-registering the same token reassigns it and clears any revocation.
 * Push payloads never carry couple-event content — only a generic wake.
 */
export const registerPushTokenBodySchema = z.object({
  token: z.string().trim().min(1).max(512),
  platform: devicePlatformSchema,
  deviceId: idSchema.optional(),
});

export type RegisterPushTokenBody = z.infer<typeof registerPushTokenBodySchema>;

export const registerPushTokenResponseSchema = z.object({
  registered: z.literal(true),
  platform: devicePlatformSchema,
  deviceId: idSchema.nullable(),
});

export type RegisterPushTokenResponse = z.infer<typeof registerPushTokenResponseSchema>;

export const revokePushTokenBodySchema = z.object({
  token: z.string().trim().min(1).max(512),
});

export type RevokePushTokenBody = z.infer<typeof revokePushTokenBodySchema>;

export const revokePushTokenResponseSchema = z.object({
  /** False when the token was unknown or already revoked for this user. */
  revoked: z.boolean(),
});

export type RevokePushTokenResponse = z.infer<typeof revokePushTokenResponseSchema>;

/**
 * The structured API error body produced by the server's error handling
 * plugin for all 4xx/5xx responses.
 */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

/**
 * Single source of truth for HTTP routes shared by the server (route
 * registration + response serialization) and the mobile API client
 * (URL construction + response parsing). Client and server import the
 * same object, so routes cannot silently drift.
 */
export const httpRoutes = {
  health: {
    method: "GET",
    path: "/health",
    response: healthResponseSchema,
  },
  createMovieDate: {
    method: "POST",
    path: "/movie-dates",
    body: createMovieDateBodySchema,
    response: movieDateViewSchema,
  },
  getMovieDate: {
    method: "GET",
    path: "/movie-dates/:id",
    response: movieDateViewSchema,
  },
  listMovieDates: {
    method: "GET",
    path: "/movie-dates",
    response: movieDateListSchema,
  },
  setMovieDateReadiness: {
    method: "PATCH",
    path: "/movie-dates/:id/readiness",
    body: setMovieDateReadinessBodySchema,
    response: movieDateViewSchema,
  },
  setMovieDateMedia: {
    method: "PATCH",
    path: "/movie-dates/:id/media",
    body: setMovieDateMediaBodySchema,
    response: movieDateViewSchema,
  },
  startMovieDate: {
    method: "POST",
    path: "/movie-dates/:id/start",
    response: movieDateViewSchema,
  },
  createCouple: {
    method: "POST",
    path: "/couples",
    body: createCoupleBodySchema,
    response: coupleViewSchema,
  },
  getMyCouple: {
    method: "GET",
    path: "/couple",
    response: coupleViewSchema,
  },
  joinCouple: {
    method: "POST",
    path: "/couple/join",
    response: coupleViewSchema,
  },
  leaveCouple: {
    method: "POST",
    path: "/couple/leave",
    response: leaveCoupleResponseSchema,
  },
  getMe: {
    method: "GET",
    path: "/me",
    response: userProfileSchema,
  },
  updateProfile: {
    method: "PATCH",
    path: "/me/profile",
    body: updateProfileBodySchema,
    response: userProfileSchema,
  },
  registerDevice: {
    method: "POST",
    path: "/me/devices",
    body: registerDeviceBodySchema,
    response: deviceViewSchema,
  },
  listDevices: {
    method: "GET",
    path: "/me/devices",
    response: deviceListSchema,
  },
  revokeDevice: {
    method: "DELETE",
    path: "/me/devices/:id",
    response: deviceViewSchema,
  },
  registerPushToken: {
    method: "POST",
    path: "/me/push-token",
    body: registerPushTokenBodySchema,
    response: registerPushTokenResponseSchema,
  },
  revokePushToken: {
    method: "DELETE",
    path: "/me/push-token",
    body: revokePushTokenBodySchema,
    response: revokePushTokenResponseSchema,
  },
  createInvite: {
    method: "POST",
    path: "/couple/invites",
    response: createInviteResponseSchema,
  },
  acceptInvite: {
    method: "POST",
    path: "/couple/invites/accept",
    body: acceptInviteBodySchema,
    response: coupleViewSchema,
  },
  disconnectCouple: {
    method: "POST",
    path: "/couple/disconnect",
    response: leaveCoupleResponseSchema,
  },
  createDate: {
    method: "POST",
    path: "/dates",
    body: createDateBodySchema,
    response: dateViewSchema,
  },
  listDates: {
    method: "GET",
    path: "/dates",
    response: dateListSchema,
  },
  getDate: {
    method: "GET",
    path: "/dates/:id",
    response: dateViewSchema,
  },
  updateDateStatus: {
    method: "PATCH",
    path: "/dates/:id/status",
    body: updateDateStatusBodySchema,
    response: dateViewSchema,
  },
} as const satisfies Record<string, HttpRouteDef>;

export type HttpRouteName = keyof typeof httpRoutes;