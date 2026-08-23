import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { toCoupleView } from "@couple-os/shared";
import {
  apiErrorSchema,
  createCoupleBodySchema,
  httpRoutes,
  type CreateCoupleBody,
} from "@couple-os/contracts";
import { UserAlreadyInCoupleError, type CoupleStore } from "@couple-os/db";
import { requireUser } from "../plugins/auth";

export interface CoupleRoutesOptions {
  couples: CoupleStore;
}

/**
 * Couple identity API.
 *
 * A couple is a shared domain entity, never a client-supplied proof. Every
 * protected operation resolves the couple from the authenticated user's
 * membership:
 *
 *   authenticated user → couple membership → authorized couple
 *
 * `GET /couple` is intentionally membership-resolved (no couple id in the
 * path), so one couple's private space can never be fetched by a couple id.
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
}