import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { toMovieDateView } from "@couple-os/shared";
import {
  apiErrorSchema,
  createMovieDateBodySchema,
  httpRoutes,
  setMovieDateMediaBodySchema,
  setMovieDateReadinessBodySchema,
  type CreateMovieDateBody,
  type SetMovieDateMediaBody,
  type SetMovieDateReadinessBody,
} from "@couple-os/contracts";
import {
  CannotStartMovieDateError,
  MediaAlreadySetError,
  MovieDateNotFoundError,
  NotAMemberError,
  type CoupleStore,
  type MovieDateStore,
} from "@couple-os/db";
import { requireIdParam, requireUser } from "../plugins/auth";
import type { MovieDateBroadcaster } from "../realtime/broadcast";
import { getActiveCouple, partnersMatchCouple } from "./activeCouple";

export interface MovieDateRoutesOptions {
  movieDates: MovieDateStore;
  couples: CoupleStore;
  broadcaster: MovieDateBroadcaster;
}

function notFound(reply: import("fastify").FastifyReply) {
  return reply.status(404).send({ error: { code: "NOT_FOUND", message: "Movie Date not found" } });
}

function forbidden(reply: import("fastify").FastifyReply) {
  return reply.status(403).send({ error: { code: "FORBIDDEN", message: "Not a member of this Movie Date" } });
}

function noCouple(reply: import("fastify").FastifyReply) {
  return reply.status(404).send({
    error: { code: "NO_COUPLE", message: "You are not part of a couple yet" },
  });
}

/**
 * Movie Date API.
 *
 * Creation is couple-authorized: a Movie Date belongs to the authenticated
 * user's couple, and that couple is never accepted from the client. The
 * server resolves the couple from membership and derives the two partners
 * from it,
 *
 *   authenticated user → couple membership → authorized couple
 *
 * so a client can never create a Movie Date for people it does not share a
 * couple with (COUPLE-020). Readiness and start remain server-authoritative
 * on the existing persisted state.
 */
export function registerMovieDates(app: FastifyInstance, options: MovieDateRoutesOptions): void {
  /**
   * Milestone 1 authorization: the caller must belong to an ACTIVE couple
   * whose partners are exactly this Movie Date's partners (and couple_id
   * when present). A disconnected ex-partner fails here even though the
   * stale partner fields still name them.
   */
  async function authorizeMovieDate(userId: string, id: string) {
    const record = await options.movieDates.getById(id);
    if (record === null) {
      return { record: null, allowed: false } as const;
    }
    const couple = await getActiveCouple(options.couples, userId);
    const allowed =
      couple !== null &&
      partnersMatchCouple(couple, record.partnerAId, record.partnerBId) &&
      (record.coupleId === null || record.coupleId === couple.id);
    return { record, allowed } as const;
  }

  app.post(
    httpRoutes.createMovieDate.path,
    {
      schema: {
        body: createMovieDateBodySchema,
        response: {
          201: httpRoutes.createMovieDate.response,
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
      const body = createMovieDateBodySchema.parse(request.body) as CreateMovieDateBody;
      const record = await options.movieDates.create({
        id: randomUUID(),
        name: body.name,
        coupleId: couple.id,
        partnerAId: couple.partnerAId,
        partnerBId: couple.partnerBId,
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
      const id = requireIdParam(request, reply);
      if (id === null) {
        return reply;
      }
      const { record, allowed } = await authorizeMovieDate(user.id, id);
      if (record === null) {
        return notFound(reply);
      }
      if (!allowed) {
        return forbidden(reply);
      }
      return toMovieDateView(record);
    },
  );

  app.get(
    httpRoutes.listMovieDates.path,
    {
      schema: {
        response: {
          200: httpRoutes.listMovieDates.response,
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
      const records = await options.movieDates.listForCouple({
        partnerAId: couple.partnerAId,
        partnerBId: couple.partnerBId,
      });
      return records.map(toMovieDateView);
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
      const id = requireIdParam(request, reply);
      if (id === null) {
        return reply;
      }
      const body = setMovieDateReadinessBodySchema.parse(request.body) as SetMovieDateReadinessBody;
      const auth = await authorizeMovieDate(user.id, id);
      if (auth.record === null) {
        return notFound(reply);
      }
      if (!auth.allowed) {
        return forbidden(reply);
      }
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

  app.patch(
    httpRoutes.setMovieDateMedia.path,
    {
      schema: {
        body: setMovieDateMediaBodySchema,
        response: {
          200: httpRoutes.setMovieDateMedia.response,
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
      const id = requireIdParam(request, reply);
      if (id === null) {
        return reply;
      }
      const body = setMovieDateMediaBodySchema.parse(request.body) as SetMovieDateMediaBody;
      const auth = await authorizeMovieDate(user.id, id);
      if (auth.record === null) {
        return notFound(reply);
      }
      if (!auth.allowed) {
        return forbidden(reply);
      }
      try {
        const record = await options.movieDates.setMediaSource({ id, userId: user.id, media: body });
        const view = toMovieDateView(record);
        options.broadcaster.emitMediaSourceUpdated(id, view);
        return view;
      } catch (error) {
        if (error instanceof MovieDateNotFoundError) {
          return notFound(reply);
        }
        if (error instanceof NotAMemberError) {
          return forbidden(reply);
        }
        if (error instanceof MediaAlreadySetError) {
          return reply.status(409).send({
            error: { code: "MEDIA_FIXED", message: "The Movie Date media source is already fixed" },
          });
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
      const id = requireIdParam(request, reply);
      if (id === null) {
        return reply;
      }
      const auth = await authorizeMovieDate(user.id, id);
      if (auth.record === null) {
        return notFound(reply);
      }
      if (!auth.allowed) {
        return forbidden(reply);
      }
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
            error: {
              code: "NOT_READY",
              message:
                "Movie Date cannot start until a movie is fixed and both partners are ready",
            },
          });
        }
        throw error;
      }
    },
  );
}