import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply } from "fastify";
import { toDateView } from "@couple-os/shared";
import {
  apiErrorSchema,
  createDateBodySchema,
  httpRoutes,
  type CreateDateBody,
} from "@couple-os/contracts";
import type { CoupleStore, DateStore } from "@couple-os/db";
import { requireUser } from "../plugins/auth";

export interface DateRoutesOptions {
  dates: DateStore;
  couples: CoupleStore;
}

/**
 * Shared date API.
 *
 * A date always belongs to a couple, and that couple is never accepted from
 * the client: every operation resolves the couple from the authenticated
 * user's membership first,
 *
 *   authenticated user → couple membership → authorized couple
 *
 * so one couple can never create or read another couple's dates.
 */
export function registerDates(app: FastifyInstance, options: DateRoutesOptions): void {
  app.post(
    httpRoutes.createDate.path,
    {
      schema: {
        body: createDateBodySchema,
        response: {
          201: httpRoutes.createDate.response,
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
      const couple = await options.couples.getForUser(user.id);
      if (couple === null) {
        return noCouple(reply);
      }
      const body = createDateBodySchema.parse(request.body) as CreateDateBody;
      const record = await options.dates.create({
        id: randomUUID(),
        coupleId: couple.id,
        title: body.title,
        scheduledFor: body.scheduledFor,
        notes: body.notes ?? null,
      });
      void reply.status(201);
      return toDateView(record);
    },
  );

  app.get(
    httpRoutes.listDates.path,
    {
      schema: {
        response: {
          200: httpRoutes.listDates.response,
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
      const couple = await options.couples.getForUser(user.id);
      if (couple === null) {
        return noCouple(reply);
      }
      const records = await options.dates.listForCouple(couple.id);
      return records.map(toDateView);
    },
  );
}

function noCouple(reply: FastifyReply): FastifyReply {
  return reply.status(404).send({
    error: { code: "NO_COUPLE", message: "You are not part of a couple yet" },
  });
}
