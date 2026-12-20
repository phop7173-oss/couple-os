import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import {
  apiErrorSchema,
  httpRoutes,
  registerPushTokenBodySchema,
  revokePushTokenBodySchema,
  type RegisterPushTokenBody,
  type RevokePushTokenBody,
} from "@couple-os/contracts";
import type { ConnectionStore, RealtimeStore } from "@couple-os/db";
import { requireUser, type AuthenticatedUser } from "../plugins/auth";
import type { ServerConfig } from "../config";

export interface PushRoutesOptions {
  connection: ConnectionStore;
  realtime: RealtimeStore;
  config: ServerConfig;
}

/**
 * Milestone 2 push-token registration API.
 *
 * Tokens bind to the authenticated user (server-derived identity); an
 * optional `deviceId` must name one of the caller's own active devices.
 * Registering a token that belonged to someone else reassigns it — the
 * token identifies an installation, and only its current holder can
 * present it. Dispatch itself stays disabled until EXPO_PUSH_ENABLED and
 * the mobile notification credentials exist; registration is harmless
 * before then and makes enabling push a config change, not a migration.
 */
export function registerPushRoutes(app: FastifyInstance, options: PushRoutesOptions): void {
  const ensureUser = async (user: AuthenticatedUser) =>
    options.connection.ensureUser({
      id: user.id,
      authProvider: options.config.auth.provider ?? user.provider ?? "unknown",
      authSubject: user.id,
      displayName: user.displayName ?? null,
    });

  app.post(
    httpRoutes.registerPushToken.path,
    {
      schema: {
        body: registerPushTokenBodySchema,
        response: {
          200: httpRoutes.registerPushToken.response,
          400: apiErrorSchema,
          401: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) return reply;
      await ensureUser(user);
      const body = registerPushTokenBodySchema.parse(request.body) as RegisterPushTokenBody;
      if (body.deviceId !== undefined) {
        const device = await options.connection.getActiveDevice(user.id, body.deviceId);
        if (device === null) {
          return reply.status(404).send({
            error: { code: "DEVICE_NOT_FOUND", message: "Device not found" },
          });
        }
      }
      const record = await options.realtime.registerPushToken({
        id: randomUUID(),
        userId: user.id,
        deviceId: body.deviceId ?? null,
        token: body.token,
        platform: body.platform,
      });
      return {
        registered: true as const,
        platform: record.platform,
        deviceId: record.deviceId,
      };
    },
  );

  app.delete(
    httpRoutes.revokePushToken.path,
    {
      schema: {
        body: revokePushTokenBodySchema,
        response: {
          200: httpRoutes.revokePushToken.response,
          400: apiErrorSchema,
          401: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) return reply;
      const body = revokePushTokenBodySchema.parse(request.body) as RevokePushTokenBody;
      const revoked = await options.realtime.revokePushToken(user.id, body.token);
      return { revoked };
    },
  );
}
