import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { toCoupleView } from "@couple-os/shared";
import {
  apiErrorSchema,
  createCoupleBodySchema,
  httpRoutes,
  leaveCoupleResponseSchema,
  type CreateCoupleBody,
} from "@couple-os/contracts";
import {
  NotCoupleMemberError,
  UserAlreadyInCoupleError,
  type CoupleStore,
} from "@couple-os/db";
import { requireUser } from "../plugins/auth";

export interface CoupleRoutesOptions {
  couples: CoupleStore;
  evictUserSockets?: (userId: string) => void;
}

/**
 * Couple identity and membership lifecycle API.
 *
 * A couple is a shared domain entity, never a client-supplied proof. Every
 * protected operation resolves the couple from the authenticated user's
 * membership:
 *
 *   authenticated user → couple membership → authorized couple
 *
 * Lifecycle (COUPLE-015):
 *   POST /couples      — establish a PENDING couple; the caller's own
 *                        membership is confirmed, the other partner must
 *                        accept. No client can bind a non-consenting user
 *                        into an active couple.
 *   GET  /couple       — membership-resolved view including lifecycle state.
 *   POST /couple/join  — accept your own pending membership → ACTIVE.
 *   POST /couple/leave — dissolve your couple; both partners return to
 *                        "no couple", so stale sessions lose all
 *                        membership-resolved access.
 *
 * `GET`/`join`/`leave` carry no couple id: one couple's private space can
 * never be targeted by id, so cross-couple access is structurally impossible.
 */
export function registerCouples(app: FastifyInstance, options: CoupleRoutesOptions): void {
  app.post(
    httpRoutes.createCouple.path,
    {
      schema: {
        body: createCoupleBodySchema,
        response: {
          201: httpRoutes.createCouple.response,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) {
        return reply;
      }
      const body = createCoupleBodySchema.parse(request.body) as CreateCoupleBody;
      if (body.partnerAId !== user.id && body.partnerBId !== user.id) {
        return reply.status(403).send({
          error: { code: "FORBIDDEN", message: "You can only establish a couple that you are part of" },
        });
      }
      try {
        const record = await options.couples.create({
          id: randomUUID(),
          partnerAId: body.partnerAId,
          partnerBId: body.partnerBId,
          confirmedBy: body.partnerAId === user.id ? "A" : "B",
        });
        void reply.status(201);
        return toCoupleView(record);
      } catch (error) {
        if (error instanceof UserAlreadyInCoupleError) {
          return reply.status(409).send({
            error: { code: "COUPLE_EXISTS", message: "You are already part of a couple" },
          });
        }
        throw error;
      }
    },
  );

  app.get(
    httpRoutes.getMyCouple.path,
    {
      schema: {
        response: {
          200: httpRoutes.getMyCouple.response,
          400: apiErrorSchema,
          401: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) {
        return reply;
      }
      const record = await options.couples.getForUser(user.id);
      if (record === null) {
        return reply.status(404).send({
          error: { code: "NO_COUPLE", message: "You are not part of a couple yet" },
        });
      }
      return toCoupleView(record);
    },
  );

  app.post(
    httpRoutes.joinCouple.path,
    {
      schema: {
        response: {
          200: httpRoutes.joinCouple.response,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) {
        return reply;
      }
      const record = await options.couples.getForUser(user.id);
      if (record === null) {
        return reply.status(404).send({
          error: { code: "NO_COUPLE", message: "You are not part of a couple yet" },
        });
      }
      try {
        const confirmed = await options.couples.confirmMembership({ id: record.id, userId: user.id });
        return toCoupleView(confirmed);
      } catch (error) {
        if (error instanceof NotCoupleMemberError) {
          // Defensive only: getForUser above guarantees membership; kept so
          // the store contract stays authoritative under any race.
          return reply.status(403).send({
            error: { code: "FORBIDDEN", message: "You are not a member of this couple" },
          });
        }
        throw error;
      }
    },
  );

  app.post(
    httpRoutes.leaveCouple.path,
    {
      schema: {
        response: {
          200: leaveCoupleResponseSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) {
        return reply;
      }
      const record = await options.couples.getForUser(user.id);
      if (record === null) {
        return reply.status(404).send({
          error: { code: "NO_COUPLE", message: "You are not part of a couple yet" },
        });
      }
      await options.couples.disconnect(record.id);
      options.evictUserSockets?.(record.partnerAId);
      options.evictUserSockets?.(record.partnerBId);
      return { left: true };
    },
  );
}