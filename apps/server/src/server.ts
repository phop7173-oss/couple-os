import { createConnectionStore, createCoupleStore, createDatabaseClient, createDateStore, createMovieDateStore } from "@couple-os/db";
import { buildApp } from "./app";
import { loadConfig } from "./config";

async function main(): Promise<void> {
  const config = loadConfig();
  const database = createDatabaseClient(config.databaseUrl);
  const movieDates = createMovieDateStore(database);
  const couples = createCoupleStore(database);
  const dates = createDateStore(database);
  const connection = createConnectionStore(database, couples);
  const app = await buildApp({ config, database, movieDates, couples, dates, connection });

  if (database.pool === null) {
    app.log.warn(
      "Movie Date, couple, and date state are stored in the NON-PERSISTENT in-memory store because no DATABASE_URL is set. " +
        "State is lost when the server stops. Set DATABASE_URL and run `pnpm db:migrate` for durable storage.",
    );
  }

  await app.listen({ host: config.host, port: config.port });
  app.log.info(`Couple OS server listening on http://${config.host}:${config.port}`);

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info(`Received ${signal}; shutting down`);
    await app.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((error: unknown) => {
  console.error("Failed to start Couple OS server", error);
  process.exit(1);
});