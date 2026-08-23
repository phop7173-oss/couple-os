import type { FastifyInstance } from "fastify";
import { APP_NAME, APP_VERSION, nowIso } from "@couple-os/shared";
import { httpRoutes } from "@couple-os/contracts";
import { checkDatabaseStatus, type DatabaseClient } from "@couple-os/db";

/**
 * GET /health
 *
 * Reports the truthful application health state. Database status is one
 * of `ok`, `not_configured`, or `unavailable` — never a fabricated success.
 */
export function registerHealthRoute(app: FastifyInstance, database: DatabaseClient): void {
  app.get(
    httpRoutes.health.path,
    {
      schema: {
        response: { 200: httpRoutes.health.response },
      },
    },
    async () => {
      const databaseStatus = await checkDatabaseStatus(database);
      return {
        app: APP_NAME,
        version: APP_VERSION,
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: nowIso(),
        database: databaseStatus,
      };
    },
  );
}