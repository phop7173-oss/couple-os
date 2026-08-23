import type { FastifyInstance } from "fastify";

export interface ErrorBody {
  error: {
    code: string;
    message: string;
  };
}

interface ErrorLike {
  statusCode?: number;
  code?: string;
  message?: string;
}

function toErrorLike(error: unknown): ErrorLike {
  if (typeof error !== "object" || error === null) {
    return {};
  }
  const record = error as Record<string, unknown>;
  return {
    statusCode: typeof record.statusCode === "number" ? record.statusCode : undefined,
    code: typeof record.code === "string" ? record.code : undefined,
    message: typeof record.message === "string" ? record.message : undefined,
  };
}

/**
 * Centralized error handling.
 *
 * - Unknown routes return a structured 404.
 * - Client errors (4xx) return a structured body with a safe message.
 * - Internal errors are logged server-side and returned as a generic,
 *   sanitized 500 with no stack traces or internal state.
 */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setNotFoundHandler((request, reply) => {
    void reply.status(404).send({
      error: {
        code: "NOT_FOUND",
        message: `Route ${request.method} ${request.url} not found`,
      },
    });
  });

  app.setErrorHandler((error, request, reply) => {
    const like = toErrorLike(error);
    const statusCode = like.statusCode ?? 500;

    if (statusCode >= 400 && statusCode < 500) {
      return reply.status(statusCode).send({
        error: {
          code: like.code ?? "BAD_REQUEST",
          message: like.message || "Bad request",
        },
      });
    }

    request.log.error({ err: error }, "unhandled error");
    return reply.status(500).send({
      error: {
        code: "INTERNAL_ERROR",
        message: "Internal server error",
      },
    });
  });
}