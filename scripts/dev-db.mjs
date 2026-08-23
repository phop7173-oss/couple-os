/**
 * Local live-PostgreSQL dev server using PGlite (real PostgreSQL compiled to
 * WASM) exposed over the real PostgreSQL wire protocol via pglite-socket.
 *
 * No Docker or system-installed PostgreSQL is required. State persists to
 * `.local/pglite`, so a server restart keeps Movie Date data — this is what
 * the "persistence across restart" verification exercises.
 *
 * Usage:
 *   node scripts/dev-db.mjs [--port 5432] [--data-dir .local/pglite]
 *
 * Prints the DATABASE_URL connection string once it is listening.
 */
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const args = process.argv.slice(2);
const portArg = args.indexOf("--port");
const port = portArg === -1 ? 5432 : Number(args[portArg + 1]);
const dataDirArg = args.indexOf("--data-dir");
const dataDir = dataDirArg === -1 ? ".local/pglite" : args[dataDirArg + 1];

const fs = await import("node:fs");
await fs.promises.mkdir(dataDir, { recursive: true });

const db = await PGlite.create({ dataDir });
const server = new PGLiteSocketServer({
  db,
  port,
  host: "127.0.0.1",
  maxConnections: 10,
});
await server.start();

console.log(server.getServerConn());

async function shutdown(signal) {
  console.log(`Received ${signal}; shutting down`);
  await server.stop();
  await db.close();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));