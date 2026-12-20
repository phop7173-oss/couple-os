import type { FastifyInstance } from "fastify";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";
import {
  createConnectionStore,
  type ConnectionStore,
  type CoupleStore,
  type DatabaseClient,
  type DateStore,
  type MovieDateStore,
} from "@couple-os/db";
import { registerHealthRoute } from "./routes/health";
import { registerMovieDates } from "./routes/movie-dates";
import { registerCouples } from "./routes/couples";
import { registerDates } from "./routes/dates";
import { registerConnection } from "./routes/connection";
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
  /** Milestone 1 connection store; defaults to one derived from `database`. */
  connection?: ConnectionStore;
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
export async function buildApp({ config, database, movieDates, couples, dates, connection, authVerifier }: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: config.logLevel },
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // CORS: an explicit `CORS_ORIGIN` allow-list restricts which browser
  // origins may read responses (the production fail-closed posture). An
  // empty list — the documented local-development default — reflects the
  // request origin instead, so the Expo web client (any local port) can
  // read the API in the browser. `<@fastify/cors>` treats an empty array as
  // "allow no origin", which silently breaks web; reflecting is the intent.
  await app.register(cors, {
    origin: config.corsOrigin.length === 0 ? true : config.corsOrigin,
    // The API uses GET (read), POST (create/start/join), and PATCH
    // (readiness, media, date-status). `@fastify/cors` does NOT reflect the
    // browser's `Access-Control-Request-Method`; it serves this fixed list, so
    // PATCH must be listed explicitly or every browser PATCH (Movie Date
    // readiness + media) is CORS-blocked on the web client. OPTIONS is the
    // CORS preflight itself.
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  });

  registerErrorHandler(app);

  const verifier = authVerifier === undefined ? createAuthVerifier(config.auth) : authVerifier;
  registerAuthSeam(app, { auth: config.auth, verifier });

  registerHealthRoute(app, database);

  const realtime = registerRealtime(app, {
    auth: config.auth,
    verifier,
    corsOrigin: config.corsOrigin,
    movieDates,
    couples,
  });

  const evictUserSockets = (userId: string): void => {
    for (const socket of realtime.sockets.sockets.values()) {
      if (socket.data.user?.id === userId) {
        socket.disconnect(true);
      }
    }
  };

  registerMovieDates(app, {
    movieDates,
    couples,
    broadcaster: createMovieDateBroadcaster(realtime),
  });

  registerCouples(app, { couples, evictUserSockets });

  registerConnection(app, {
    connection: connection ?? createConnectionStore(database, couples),
    couples,
    config,
    evictUserSockets,
  });

  registerDates(app, { dates, couples });

  return app;
}