import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply } from "fastify";
import { canTransitionDateStatus, toDateView } from "@couple-os/shared";
import {
  apiErrorSchema,
  createDateBodySchema,
  httpRoutes,
  updateDateStatusBodySchema,
  type CreateDateBody,
} from "@couple-os/contracts";
import type { CoupleStore, DateStore } from "@couple-os/db";
import { requireIdParam, requireUser } from "../plugins/auth";
import { getActiveCouple } from "./activeCouple";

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
 * so one couple can never create, read, or change another couple's dates.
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
      const couple = await getActiveCouple(options.couples, user.id);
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
        location: body.location ?? null,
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
      const couple = await getActiveCouple(options.couples, user.id);
      if (couple === null) {
        return noCouple(reply);
      }
      const records = await options.dates.listForCouple(couple.id);
      return records.map(toDateView);
    },
  );

  app.get(
    httpRoutes.getDate.path,
    {
      schema: {
        response: {
          200: httpRoutes.getDate.response,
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
      const couple = await getActiveCouple(options.couples, user.id);
      if (couple === null) {
        return noCouple(reply);
      }
      const id = requireIdParam(request, reply);
      if (id === null) {
        return reply;
      }
      const record = await options.dates.getForCouple(couple.id, id);
      // Unknown and foreign dates are deliberately indistinguishable, so a
      // date's existence is never leaked across couples.
      if (record === null) {
        return reply.status(404).send({
          error: { code: "DATE_NOT_FOUND", message: "This date does not exist in your shared space" },
        });
      }
      return toDateView(record);
    },
  );

  app.patch(
    httpRoutes.updateDateStatus.path,
    {
      schema: {
        body: updateDateStatusBodySchema,
        response: {
          200: httpRoutes.updateDateStatus.response,
          400: apiErrorSchema,
          401: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) {
        return reply;
      }
      const couple = await getActiveCouple(options.couples, user.id);
      if (couple === null) {
        return noCouple(reply);
      }
      const id = requireIdParam(request, reply);
      if (id === null) {
        return reply;
      }
      const record = await options.dates.getForCouple(couple.id, id);
      // Unknown and foreign dates stay indistinguishable on the write path.
      if (record === null) {
        return reply.status(404).send({
          error: { code: "DATE_NOT_FOUND", message: "This date does not exist in your shared space" },
        });
      }
      const body = updateDateStatusBodySchema.parse(request.body);
      // The transition map is the only authority: a client may name a real
      // status that is simply not legal from here (e.g. COMPLETED → ACTIVE),
      // which is a state conflict rather than malformed input.
      if (!canTransitionDateStatus(record.status, body.status)) {
        return reply.status(409).send({
          error: {
            code: "INVALID_STATUS_TRANSITION",
            message: `A date cannot move from ${record.status} to ${body.status}`,
          },
        });
      }
      const updated = await options.dates.updateStatus({
        coupleId: couple.id,
        dateId: id,
        status: body.status,
      });
      if (updated === null) {
        return reply.status(404).send({
          error: { code: "DATE_NOT_FOUND", message: "This date does not exist in your shared space" },
        });
      }
      return toDateView(updated);
    },
  );
}

function noCouple(reply: FastifyReply): FastifyReply {
  return reply.status(404).send({
    error: { code: "NO_COUPLE", message: "You are not part of a couple yet" },
  });
}
