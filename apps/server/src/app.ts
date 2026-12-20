import type { FastifyInstance } from "fastify";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";
import {
  createConnectionStore,
  createRealtimeStore,
  type ConnectionStore,
  type CoupleStore,
  type DatabaseClient,
  type DateStore,
  type MovieDateStore,
  type RealtimeStore,
} from "@couple-os/db";
import { registerHealthRoute } from "./routes/health";
import { registerMovieDates } from "./routes/movie-dates";
import { registerCouples } from "./routes/couples";
import { registerDates } from "./routes/dates";
import { registerConnection } from "./routes/connection";
import { registerPushRoutes } from "./routes/push";
import { createPushDispatcher, type PushDispatcher } from "./push";
import type { RateLimitRule, RateLimitedEvent } from "./realtime/rate-limit";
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
  /** Milestone 2 realtime store; defaults to one derived from `database`. */
  realtime?: RealtimeStore;
  /** Milestone 2 push dispatcher; defaults to Expo per `config.push`. */
  pushDispatcher?: PushDispatcher;
  /** Per-event realtime rate-limit overrides (tests use tiny limits). */
  rateLimits?: Partial<Record<RateLimitedEvent, RateLimitRule>>;
  /** Max events in one couple:join replay batch (tests use tiny caps). */
  replayLimit?: number;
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
export async function buildApp({ config, database, movieDates, couples, dates, connection, realtime: realtimeStoreOption, pushDispatcher, rateLimits, replayLimit, authVerifier }: BuildAppOptions): Promise<FastifyInstance> {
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

  // One connection/realtime store instance shared by HTTP routes and the
  // realtime layer, so device binding, event log and push registrations
  // can never diverge between transports.
  const connectionStore = connection ?? createConnectionStore(database, couples);
  const realtimeStore = realtimeStoreOption ?? createRealtimeStore(database);

  const realtime = registerRealtime(app, {
    auth: config.auth,
    verifier,
    corsOrigin: config.corsOrigin,
    movieDates,
    couples,
    connection: connectionStore,
    realtimeStore,
    pushDispatcher: pushDispatcher ?? createPushDispatcher(config.push),
    rateLimits,
    replayLimit,
  });

  const evictUserSockets = (userId: string): void => {
    for (const socket of realtime.sockets.sockets.values()) {
      if (socket.data.user?.id === userId) {
        socket.disconnect(true);
      }
    }
  };

  // Milestone 2: device revocation disconnects exactly that device's live
  // sockets (other devices of the same user stay connected) and revokes
  // its push tokens.
  const evictDeviceSockets = (deviceId: string): void => {
    for (const socket of realtime.sockets.sockets.values()) {
      if (socket.data.deviceId === deviceId) {
        socket.disconnect(true);
      }
    }
  };
  const onDeviceRevoked = async (deviceId: string): Promise<void> => {
    evictDeviceSockets(deviceId);
    try {
      await realtimeStore.revokePushTokensForDevice(deviceId);
    } catch (error) {
      app.log.error({ err: error, deviceId }, "failed to revoke device push tokens");
    }
  };

  registerMovieDates(app, {
    movieDates,
    couples,
    broadcaster: createMovieDateBroadcaster(realtime),
  });

  registerCouples(app, { couples, evictUserSockets });

  registerConnection(app, {
    connection: connectionStore,
    couples,
    config,
    evictUserSockets,
    onDeviceRevoked,
  });

  registerPushRoutes(app, { connection: connectionStore, realtime: realtimeStore, config });

  registerDates(app, { dates, couples });

  return app;
}