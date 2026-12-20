import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import {
  INVITE_TTL_HOURS,
  inviteLinkForCode,
  normalizeInviteCode,
  toCoupleView,
} from "@couple-os/shared";
import {
  acceptInviteBodySchema,
  apiErrorSchema,
  httpRoutes,
  registerDeviceBodySchema,
  updateProfileBodySchema,
  type AcceptInviteBody,
  type RegisterDeviceBody,
  type UpdateProfileBody,
} from "@couple-os/contracts";
import {
  DeviceLimitError,
  DeviceNotFoundError,
  InviteInvalidError,
  InviteSelfAcceptError,
  UserAlreadyInCoupleError,
  type ConnectionStore,
  type CoupleStore,
} from "@couple-os/db";
import { requireIdParam, requireUser, type AuthenticatedUser } from "../plugins/auth";
import type { ServerConfig } from "../config";

export interface ConnectionRoutesOptions {
  connection: ConnectionStore;
  couples: CoupleStore;
  config: ServerConfig;
  /** Evicts live sockets for a user (disconnect revocation). */
  evictUserSockets?: (userId: string) => void;
  /**
   * Milestone 2: after a device is revoked, disconnect its live sockets
   * (only that device) and revoke its push tokens. Awaited; failures are
   * logged by the caller wiring and never resurrect the device.
   */
  onDeviceRevoked?: (deviceId: string) => Promise<void>;
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** 80-bit invite code in grouped Crockford base32. */
export function generateInviteCode(): string {
  const bytes = randomBytes(10);
  let bits = 0n;
  for (const byte of bytes) {
    bits = (bits << 8n) | BigInt(byte);
  }
  let raw = "";
  for (let i = 0; i < 16; i += 1) {
    raw = CROCKFORD[Number(bits & 31n)] + raw;
    bits >>= 5n;
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}`;
}

export function hashInviteCode(code: string): string {
  return createHash("sha256").update(code, "utf8").digest("hex");
}

/**
 * Milestone 1 connection-core API: profile, devices, pairing invites,
 * disconnect. Every route resolves identity from the verified token (or
 * dev header in dev mode) and membership from the server — never from a
 * client-supplied couple/user id.
 */
export function registerConnection(app: FastifyInstance, options: ConnectionRoutesOptions): void {
  const ensureUser = async (user: AuthenticatedUser) =>
    options.connection.ensureUser({
      id: user.id,
      authProvider: options.config.auth.provider ?? user.provider ?? "unknown",
      authSubject: user.id,
      displayName: user.displayName ?? null,
    });

  // Invite-accept rate limit: fixed window per authenticated user.
  const acceptAttempts = new Map<string, { count: number; windowStart: number }>();
  const acceptRateLimited = (userId: string): boolean => {
    const now = Date.now();
    const entry = acceptAttempts.get(userId);
    if (entry === undefined || now - entry.windowStart > 60 * 60 * 1000) {
      acceptAttempts.set(userId, { count: 1, windowStart: now });
      return false;
    }
    entry.count += 1;
    return entry.count > 10;
  };

  app.get(
    httpRoutes.getMe.path,
    { schema: { response: { 200: httpRoutes.getMe.response, 401: apiErrorSchema } } },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) return reply;
      return ensureUser(user);
    },
  );

  app.patch(
    httpRoutes.updateProfile.path,
    {
      schema: {
        body: updateProfileBodySchema,
        response: { 200: httpRoutes.updateProfile.response, 400: apiErrorSchema, 401: apiErrorSchema },
      },
    },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) return reply;
      await ensureUser(user);
      const body = updateProfileBodySchema.parse(request.body) as UpdateProfileBody;
      return options.connection.updateProfile(user.id, body);
    },
  );

  app.post(
    httpRoutes.registerDevice.path,
    {
      schema: {
        body: registerDeviceBodySchema,
        response: {
          201: httpRoutes.registerDevice.response,
          400: apiErrorSchema,
          401: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) return reply;
      await ensureUser(user);
      const body = registerDeviceBodySchema.parse(request.body) as RegisterDeviceBody;
      try {
        const device = await options.connection.registerDevice({
          id: randomUUID(),
          userId: user.id,
          installationId: body.installationId,
          name: body.name,
          platform: body.platform,
          publicKey: body.publicKey,
        });
        void reply.status(201);
        return device;
      } catch (error) {
        if (error instanceof DeviceLimitError) {
          return reply.status(409).send({
            error: {
              code: "DEVICE_LIMIT",
              message: "This account already has the maximum number of devices. Revoke one first.",
            },
          });
        }
        throw error;
      }
    },
  );

  app.get(
    httpRoutes.listDevices.path,
    { schema: { response: { 200: httpRoutes.listDevices.response, 401: apiErrorSchema } } },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) return reply;
      await ensureUser(user);
      return options.connection.listDevices(user.id);
    },
  );

  app.delete(
    httpRoutes.revokeDevice.path,
    {
      schema: {
        response: {
          200: httpRoutes.revokeDevice.response,
          400: apiErrorSchema,
          401: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) return reply;
      const id = requireIdParam(request, reply);
      if (id === null) return reply;
      try {
        const device = await options.connection.revokeDevice(user.id, id);
        await options.onDeviceRevoked?.(device.id);
        return device;
      } catch (error) {
        if (error instanceof DeviceNotFoundError) {
          return reply.status(404).send({
            error: { code: "DEVICE_NOT_FOUND", message: "Device not found" },
          });
        }
        throw error;
      }
    },
  );

  app.post(
    httpRoutes.createInvite.path,
    {
      schema: {
        response: {
          201: httpRoutes.createInvite.response,
          401: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) return reply;
      await ensureUser(user);
      if ((await options.couples.getForUser(user.id)) !== null) {
        return reply.status(409).send({
          error: { code: "COUPLE_EXISTS", message: "You are already part of a couple" },
        });
      }
      // One live invite at a time: creating a new code revokes older ones.
      await options.connection.revokePendingInvites(user.id);
      const code = generateInviteCode();
      const expiresAt = new Date(
        Date.now() + INVITE_TTL_HOURS * 60 * 60 * 1000,
      ).toISOString();
      const invite = await options.connection.createInvite({
        id: randomUUID(),
        inviterUserId: user.id,
        codeHash: hashInviteCode(code),
        expiresAt,
      });
      void reply.status(201);
      return { inviteId: invite.id, code, link: inviteLinkForCode(code), expiresAt };
    },
  );

  app.post(
    httpRoutes.acceptInvite.path,
    {
      schema: {
        body: acceptInviteBodySchema,
        response: {
          200: httpRoutes.acceptInvite.response,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          409: apiErrorSchema,
          429: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) return reply;
      if (acceptRateLimited(user.id)) {
        return reply.status(429).send({
          error: { code: "RATE_LIMITED", message: "Too many invite attempts. Try again later." },
        });
      }
      await ensureUser(user);
      const body = acceptInviteBodySchema.parse(request.body) as AcceptInviteBody;
      const code = normalizeInviteCode(body.code);
      if (code === null) {
        return reply.status(400).send({
          error: { code: "INVITE_INVALID", message: "Invite code is invalid or expired" },
        });
      }
      try {
        const couple = await options.connection.acceptInvite({
          codeHash: hashInviteCode(code),
          accepterUserId: user.id,
          coupleId: randomUUID(),
          now: new Date().toISOString(),
        });
        return toCoupleView(couple);
      } catch (error) {
        if (error instanceof InviteInvalidError) {
          return reply.status(400).send({
            error: { code: "INVITE_INVALID", message: "Invite code is invalid or expired" },
          });
        }
        if (error instanceof InviteSelfAcceptError) {
          return reply.status(403).send({
            error: { code: "INVITE_SELF", message: "You cannot accept your own invite" },
          });
        }
        if (error instanceof UserAlreadyInCoupleError) {
          return reply.status(409).send({
            error: { code: "COUPLE_EXISTS", message: "One of you is already part of a couple" },
          });
        }
        throw error;
      }
    },
  );

  app.post(
    httpRoutes.disconnectCouple.path,
    {
      schema: {
        response: {
          200: httpRoutes.disconnectCouple.response,
          401: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) return reply;
      const couple = await options.couples.getForUser(user.id);
      if (couple === null) {
        return reply.status(404).send({
          error: { code: "NO_COUPLE", message: "You are not part of a couple yet" },
        });
      }
      await options.couples.disconnect(couple.id);
      await options.connection.revokePendingInvites(couple.partnerAId);
      await options.connection.revokePendingInvites(couple.partnerBId);
      options.evictUserSockets?.(couple.partnerAId);
      options.evictUserSockets?.(couple.partnerBId);
      return { left: true };
    },
  );
}
