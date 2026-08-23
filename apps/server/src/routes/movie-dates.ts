import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { toMovieDateView } from "@couple-os/shared";
import {
  apiErrorSchema,
  createMovieDateBodySchema,
  httpRoutes,
  setMovieDateReadinessBodySchema,
  type CreateMovieDateBody,
  type SetMovieDateReadinessBody,
} from "@couple-os/contracts";
import {
  CannotStartMovieDateError,
  MovieDateNotFoundError,
  NotAMemberError,
  type MovieDateStore,
} from "@couple-os/db";
import { requireUser } from "../plugins/auth";
import type { MovieDateBroadcaster } from "../realtime/broadcast";

export interface MovieDateRoutesOptions {
  movieDates: MovieDateStore;
  broadcaster: MovieDateBroadcaster;
}

function notFound(reply: import("fastify").FastifyReply) {
  return reply.status(404).send({ error: { code: "NOT_FOUND", message: "Movie Date not found" } });
}

function forbidden(reply: import("fastify").FastifyReply) {
  return reply.status(403).send({ error: { code: "FORBIDDEN", message: "Not a member of this Movie Date" } });
}

/**
 * Movie Date readiness API.
 *
 * The server is the single source of truth: every readiness write and the
 * start transition are persisted (or in-memory in dev), then broadcast to
 * the date's realtime room. Clients never compute shared state locally.
 */
export function registerMovieDates(app: FastifyInstance, options: MovieDateRoutesOptions): void {
  app.post(
    httpRoutes.createMovieDate.path,
    {
      schema: {
        body: createMovieDateBodySchema,
        response: {
          201: httpRoutes.createMovieDate.response,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = requireUser(request, reply);
      if (user === null) {
        return reply;
      }
      const body = createMovieDateBodySchema.parse(request.body) as CreateMovieDateBody;
      if (body.partnerAId !== user.id && body.partnerBId !== user.id) {
        return forbidden(reply);
      }
      const record = await options.movieDates.create({
        id: randomUUID(),
        name: body.name,
        partnerAId: body.partnerAId,
        partnerBId: body.partnerBId,
      });
      void reply.status(201);
      return toMovieDateView(record);
    },
  );

  app.get(
    httpRoutes.getMovieDate.path,
    {
      schema: {
        response: {
          200: httpRoutes.getMovieDate.response,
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
      const { id } = request.params as { id: string };
      const record = await options.movieDates.getById(id);
      if (record === null) {
        return notFound(reply);
      }
      if (!(await options.movieDates.isMember({ id, userId: user.id }))) {
        return forbidden(reply);
      }
      return toMovieDateView(record);
    },
  );

  app.patch(
    httpRoutes.setMovieDateReadiness.path,
    {
      schema: {
        body: setMovieDateReadinessBodySchema,
        response: {
          200: httpRoutes.setMovieDateReadiness.response,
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
      const { id } = request.params as { id: string };
      const body = setMovieDateReadinessBodySchema.parse(request.body) as SetMovieDateReadinessBody;
      try {
        const record = await options.movieDates.setReadiness({
          id,
          userId: user.id,
          ready: body.ready,
        });
        const view = toMovieDateView(record);
        options.broadcaster.emitReadinessUpdated(id, view);
        return view;
      } catch (error) {
        if (error instanceof MovieDateNotFoundError) {
          return notFound(reply);
        }
        if (error instanceof NotAMemberError) {
          return forbidden(reply);
        }
        throw error;
      }
    },
  );

  app.post(
    httpRoutes.startMovieDate.path,
    {
      schema: {
        response: {
          200: httpRoutes.startMovieDate.response,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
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
      const { id } = request.params as { id: string };
      try {
        const record = await options.movieDates.start({ id, userId: user.id });
        const view = toMovieDateView(record);
        options.broadcaster.emitDateStarted(id, view);
        return view;
      } catch (error) {
        if (error instanceof MovieDateNotFoundError) {
          return notFound(reply);
        }
        if (error instanceof NotAMemberError) {
          return forbidden(reply);
        }
        if (error instanceof CannotStartMovieDateError) {
          return reply.status(409).send({
            error: { code: "NOT_READY", message: "Movie Date cannot start until both partners are ready" },
          });
        }
        throw error;
      }
    },
  );
}