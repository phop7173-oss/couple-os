#!/usr/bin/env node
/**
 * Runs the Vitest suite with `TEST_DATABASE_URL` pointed at a fresh embedded
 * PostgreSQL instance. This makes the live-Postgres tests (e.g.
 * `packages/db/test/postgres-movie-date-store.test.ts`) execute instead of
 * being skipped. Applies Drizzle migrations first.
 *
 * Run from the repository root: `pnpm test:postgres`.
 */
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(predicate, what, timeoutMs = 20000) {
  const start = Date.now();
  for (;;) {
    if (await predicate()) return;
    if (Date.now() - start > timeoutMs) throw new Error(`timed out waiting for ${what}`);
    await delay(250);
  }
}

function run(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: ROOT,
      env: { ...process.env, ...env },
      stdio: "inherit",
    });
    child.on("error", reject);
    child.on("exit", (code) => resolve(code));
  });
}

async function main() {
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  const { Pool } = await import("pg");

  const workDir = await mkdtemp(join(tmpdir(), "couple-os-test-pg-"));
  const pgPort = 56000 + Math.floor(Math.random() * 1000);
  const databaseUrl = `postgres://postgres:postgres@127.0.0.1:${pgPort}/postgres`;

  const pg = new EmbeddedPostgres({
    databaseDir: join(workDir, "pgdata"),
    user: "postgres",
    password: "postgres",
    port: pgPort,
    persistent: false,
  });

  try {
    console.log("Starting embedded PostgreSQL...");
    await pg.initialise();
    await pg.start();
    const pool = new Pool({ connectionString: databaseUrl });
    await waitFor(async () => {
      try {
        await pool.query("SELECT 1");
        return true;
      } catch {
        return false;
      }
    }, "PostgreSQL");
    await pool.end();

    console.log("Applying Drizzle migrations...");
    const migrate = await run("pnpm", ["--filter", "@couple-os/db", "migrate"], {
      DATABASE_URL: databaseUrl,
    });
    if (migrate !== 0) {
      throw new Error("drizzle-kit migrate failed");
    }

    console.log(`Running Vitest with TEST_DATABASE_URL set...`);
    const testExit = await run("pnpm", ["test"], { TEST_DATABASE_URL: databaseUrl });
    process.exitCode = testExit;
  } catch (error) {
    console.error("ERROR", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    try {
      await pg.stop();
    } catch {
      // already stopped
    }
    await rm(workDir, { recursive: true, force: true });
  }
}

main();