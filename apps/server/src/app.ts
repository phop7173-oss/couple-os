import type { FastifyInstance } from "fastify";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";
import type { CoupleStore, DatabaseClient, DateStore, MovieDateStore } from "@couple-os/db";
import { registerHealthRoute } from "./routes/health";
import { registerMovieDates } from "./routes/movie-dates";
import { registerCouples } from "./routes/couples";
import { registerDates } from "./routes/dates";
import { registerErrorHandler } from "./plugins/error";
import { registerAuthSeam } from "./plugins/auth";
import { registerRealtime } from "./realtime";
import { createMovieDateBroadcaster } from "./realtime/broadcast";
import { createAuthVerifier, type TokenVerifier } from "./auth";
import type { ServerConfig } from "./config";

export interface BuildAppOptions {
  config: ServerConfig;
  database: DatabaseClient;
  movieDates: MovieDateStore;
  couples: CoupleStore;
  dates: DateStore;
  /**
   * Optional injected token verifier for tests. Defaults to the verifier
   * derived from `config.auth` (null when no provider is configured).
   */
  authVerifier?: TokenVerifier | null;
}

/**
 * Builds the Fastify application (HTTP API + Socket.IO realtime in one
 * process). Everything is wired through `buildApp` so tests can exercise
 * the full app with `app.inject()` or an ephemeral listen.
 */
export async function buildApp({ config, database, movieDates, couples, dates, authVerifier }: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: config.logLevel },
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(cors, { origin: config.corsOrigin });

  registerErrorHandler(app);

  const verifier = authVerifier === undefined ? createAuthVerifier(config.auth) : authVerifier;
  registerAuthSeam(app, { auth: config.auth, verifier });

  registerHealthRoute(app, database);

  const realtime = registerRealtime(app, {
    auth: config.auth,
    verifier,
    corsOrigin: config.corsOrigin,
    movieDates,
  });

  registerMovieDates(app, {
    movieDates,
    couples,
    broadcaster: createMovieDateBroadcaster(realtime),
  });

  registerCouples(app, { couples });

  registerDates(app, { dates, couples });

  return app;
}