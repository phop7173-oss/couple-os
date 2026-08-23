#!/usr/bin/env node
/**
 * COUPLE-011 — Live PostgreSQL verification.
 *
 * Starts a real PostgreSQL server (embedded-postgres, no Docker/root needed),
 * applies the Drizzle migrations, and exercises the running Couple OS server
 * end to end against it:
 *
 *   1. Drizzle migrations apply cleanly.
 *   2. Authenticated API requests work with real signed bearer JWTs verified
 *      against a locally served JWKS (the managed-auth token path).
 *   3. Unauthorized requests are rejected.
 *   4. Couple/movie-date membership is enforced.
 *   5. Movie Date readiness persists across a server restart.
 *   6. Realtime readiness events synchronize between two authenticated sockets.
 *
 * Requires `pnpm install` (embedded-postgres is a root devDependency).
 * Run from the repository root: `pnpm verify:postgres`.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

let failures = 0;
function check(name, condition, detail = "") {
  if (condition) {
    console.log(`PASS  ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(predicate, what, timeoutMs = 20000) {
  const start = Date.now();
  for (;;) {
    const value = await predicate();
    if (value) return value;
    if (Date.now() - start > timeoutMs) {
      throw new Error(`timed out waiting for ${what}`);
    }
    await delay(250);
  }
}

function spawnCollect(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: ROOT,
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("exit", (code) => resolve({ code, stdout, stderr }));
  });
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.json();
  return { status: response.status, body };
}

async function main() {
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  const { Pool } = await import("pg");
  const { io } = await import("socket.io-client");
  const { generateKeyPair, exportJWK, SignJWT } = await import("jose");

  const workDir = await mkdtemp(join(tmpdir(), "couple-os-pg-"));
  const databaseDir = join(workDir, "pgdata");
  const pgPort = 55000 + Math.floor(Math.random() * 1000);
  const appPort = 58000 + Math.floor(Math.random() * 1000);
  const jwksPort = 59000 + Math.floor(Math.random() * 1000);
  const databaseUrl = `postgres://postgres:postgres@127.0.0.1:${pgPort}/postgres`;

  const pg = new EmbeddedPostgres({
    databaseDir,
    user: "postgres",
    password: "postgres",
    port: pgPort,
    persistent: false,
  });

  let jwksServer = null;
  const appServers = [];

  try {
    console.log("=== Starting embedded PostgreSQL ===");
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
    }, "PostgreSQL to accept connections");
    await pool.end();
    console.log(`PostgreSQL ready on 127.0.0.1:${pgPort}`);

    console.log("\n=== Applying Drizzle migrations ===");
    const migrate = await spawnCollect("pnpm", ["--filter", "@couple-os/db", "migrate"], {
      DATABASE_URL: databaseUrl,
    });
    check("drizzle-kit migrate exits 0", migrate.code === 0, migrate.stderr.slice(-400));
    if (migrate.code === 0 && /applied|No migrations to apply|executed/.test(migrate.stdout)) {
      check("drizzle-kit reports applied migrations", true, migrate.stdout.slice(0, 300));
    }

    const migrationPool = new Pool({ connectionString: databaseUrl });
    const tables = await migrationPool.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name",
    );
    await migrationPool.end();
    check(
      "movie_dates table exists after migration",
      tables.rows.some((row) => row.table_name === "movie_dates"),
      JSON.stringify(tables.rows),
    );

    console.log("\n=== Serving local JWKS for token verification ===");
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const publicJwk = await exportJWK(publicKey);
    publicJwk.kid = "couple-os-verify-key";
    publicJwk.alg = "RS256";
    jwksServer = createServer((req, res) => {
      if (req.url === "/.well-known/jwks.json") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ keys: [publicJwk] }));
        return;
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise((resolve) => jwksServer.listen(jwksPort, "127.0.0.1", resolve));
    const jwksUrl = `http://127.0.0.1:${jwksPort}/.well-known/jwks.json`;

    const ISSUER = "https://couple-os.test";
    const AUDIENCE = "couple-os";
    const sign = (subject) =>
      new SignJWT({})
        .setProtectedHeader({ alg: "RS256", kid: "couple-os-verify-key" })
        .setSubject(subject)
        .setIssuer(ISSUER)
        .setAudience(AUDIENCE)
        .setIssuedAt()
        .setExpirationTime("10m")
        .sign(privateKey);

    const AUTH_ENV = {
      HOST: "127.0.0.1",
      PORT: String(appPort),
      LOG_LEVEL: "warn",
      CORS_ORIGIN: "",
      DATABASE_URL: databaseUrl,
      AUTH_PROVIDER: "verification",
      AUTH_JWKS_URL: jwksUrl,
      AUTH_ISSUER: ISSUER,
      AUTH_AUDIENCE: AUDIENCE,
    };

    async function startServer(name) {
      const child = spawn("pnpm", ["--filter", "@couple-os/server", "start"], {
        cwd: ROOT,
        env: { ...process.env, ...AUTH_ENV },
        stdio: ["ignore", "pipe", "pipe"],
      });
      child.stderr.on("data", () => {});
      const baseUrl = `http://127.0.0.1:${appPort}`;
      await waitFor(async () => {
        try {
          const res = await fetch(`${baseUrl}/health`);
          return res.ok;
        } catch {
          return false;
        }
      }, `${name} server health`);
      appServers.push(child);
      console.log(`${name} server ready on ${baseUrl}`);
      return { child, baseUrl };
    }

    function stopServer(child) {
      return new Promise((resolve) => {
        child.once("exit", resolve);
        child.kill("SIGTERM");
        setTimeout(() => {
          if (child.exitCode === null) child.kill("SIGKILL");
        }, 8000).unref();
      });
    }

    console.log("\n=== Starting server (first boot) ===");
    const { baseUrl } = await startServer("First-boot");

    console.log("\n=== Authenticated API requests ===");
    const userA = "user-alpha-01";
    const userB = "user-bravo-01";
    const tokenA = await sign(userA);
    const tokenB = await sign(userB);
    const tokenOther = await sign("user-other-01");
    const headers = (token) => ({ authorization: `Bearer ${token}` });

    const health = await fetchJson(`${baseUrl}/health`);
    check("health returns ok", health.status === 200 && health.body.database === "ok", JSON.stringify(health.body));

    const create = await fetchJson(`${baseUrl}/movie-dates`, {
      method: "POST",
      headers: { ...headers(tokenA), "content-type": "application/json" },
      body: JSON.stringify({ name: "Live Verification Night", partnerAId: userA, partnerBId: userB }),
    });
    check("authenticated create returns 201", create.status === 201, JSON.stringify(create.body));
    const movieDateId = create.body?.id;

    const unauthorized = await fetchJson(`${baseUrl}/movie-dates`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "nope", partnerAId: userA, partnerBId: userB }),
    });
    check("request without a token is rejected", unauthorized.status === 401);

    const badToken = await fetchJson(`${baseUrl}/movie-dates/${movieDateId}`, {
      headers: headers("not-a-real-jwt"),
    });
    check("request with an invalid token is rejected", badToken.status === 401);

    const devHeader = await fetchJson(`${baseUrl}/movie-dates`, {
      method: "POST",
      headers: { "x-couple-os-dev-user": userA, "content-type": "application/json" },
      body: JSON.stringify({ name: "nope", partnerAId: userA, partnerBId: userB }),
    });
    check("dev identity header is ignored in token mode", devHeader.status === 401);

    const forbidden = await fetchJson(`${baseUrl}/movie-dates/${movieDateId}`, {
      headers: headers(tokenOther),
    });
    check("non-member is forbidden (403)", forbidden.status === 403, JSON.stringify(forbidden.body));

    const readyA = await fetchJson(`${baseUrl}/movie-dates/${movieDateId}/readiness`, {
      method: "PATCH",
      headers: { ...headers(tokenA), "content-type": "application/json" },
      body: JSON.stringify({ ready: true }),
    });
    check("partner A readiness accepted", readyA.status === 200 && readyA.body?.partnerA?.ready === true);

    const notReady = await fetchJson(`${baseUrl}/movie-dates/${movieDateId}/start`, {
      method: "POST",
      headers: headers(tokenA),
      body: JSON.stringify({}),
    });
    check("start is gated until both partners are ready (409)", notReady.status === 409);

    console.log("\n=== Realtime readiness synchronization ===");
    const socketA = io(`http://127.0.0.1:${appPort}`, {
      transports: ["websocket"],
      auth: { token: tokenA },
    });
    const socketB = io(`http://127.0.0.1:${appPort}`, {
      transports: ["websocket"],
      auth: { token: tokenB },
    });
    const socketOther = io(`http://127.0.0.1:${appPort}`, {
      transports: ["websocket"],
      auth: { token: tokenOther },
    });
    await Promise.all([
      new Promise((resolve, reject) => {
        socketA.once("connect", resolve);
        socketA.once("connect_error", reject);
      }),
      new Promise((resolve, reject) => {
        socketB.once("connect", resolve);
        socketB.once("connect_error", reject);
      }),
      new Promise((resolve, reject) => {
        socketOther.once("connect", resolve);
        socketOther.once("connect_error", reject);
      }),
    ]);
    const join = (socket) =>
      new Promise((resolve) => socket.emit("room:join", { roomKey: movieDateId }, resolve));
    const joinA = await join(socketA);
    const joinB = await join(socketB);
    const joinOther = await join(socketOther);
    check("both partners join the date room", joinA.status === "joined" && joinB.status === "joined");
    check("non-member is rejected from the room", joinOther.status === "rejected");

    const broadcastA = new Promise((resolve) => socketA.once("readiness:updated", resolve));
    const broadcastB = new Promise((resolve) => socketB.once("readiness:updated", resolve));
    const readyB = await fetchJson(`${baseUrl}/movie-dates/${movieDateId}/readiness`, {
      method: "PATCH",
      headers: { ...headers(tokenB), "content-type": "application/json" },
      body: JSON.stringify({ ready: true }),
    });
    check("partner B readiness accepted", readyB.status === 200 && readyB.body?.status === "READY");
    const [eventA, eventB] = await Promise.all([broadcastA, broadcastB]);
    check(
      "readiness:updated broadcast to both partners",
      eventA?.state?.partnerB?.ready === true && eventB?.state?.partnerB?.ready === true,
      JSON.stringify({ eventA, eventB }),
    );

    const startEventA = new Promise((resolve) => socketA.once("date:started", resolve));
    const start = await fetchJson(`${baseUrl}/movie-dates/${movieDateId}/start`, {
      method: "POST",
      headers: headers(tokenA),
      body: JSON.stringify({}),
    });
    check("date starts once both partners are ready", start.status === 200 && start.body?.status === "STARTED");
    const startedEvent = await startEventA;
    check("date:started broadcast received", startedEvent?.state?.status === "STARTED");

    socketA.disconnect();
    socketB.disconnect();
    socketOther.disconnect();

    console.log("\n=== Server restart + persistence ===");
    console.log("Stopping first-boot server...");
    await stopServer(appServers.pop());
    await delay(500);

    const { baseUrl: baseUrl2 } = await startServer("Second-boot");

    const persisted = await fetchJson(`${baseUrl2}/movie-dates/${movieDateId}`, {
      headers: headers(tokenA),
    });
    check(
      "Movie Date state survived server restart",
      persisted.status === 200 &&
        persisted.body?.id === movieDateId &&
        persisted.body?.partnerA?.ready === true &&
        persisted.body?.partnerB?.ready === true &&
        persisted.body?.status === "STARTED",
      JSON.stringify(persisted.body),
    );

    const sqlCheckPool = new Pool({ connectionString: databaseUrl });
    const rows = await sqlCheckPool.query("SELECT id, a_ready, b_ready, status FROM movie_dates WHERE id = $1", [
      movieDateId,
    ]);
    await sqlCheckPool.end();
    check(
      "rows are durably stored in PostgreSQL",
      rows.rowCount === 1 && rows.rows[0]?.a_ready === true && rows.rows[0]?.status === "STARTED",
      JSON.stringify(rows.rows),
    );

    await stopServer(appServers.pop());
  } catch (error) {
    failures += 1;
    console.error("ERROR", error && error.message ? error.message : error);
  } finally {
    for (const child of appServers) {
      await stopServer(child);
    }
    if (jwksServer !== null) {
      await new Promise((resolve) => jwksServer.close(resolve));
    }
    try {
      await pg.stop();
    } catch {
      // already stopped
    }
    await rm(workDir, { recursive: true, force: true });
  }

  console.log("\n=== SUMMARY ===");
  if (failures === 0) {
    console.log("ALL LIVE POSTGRESQL CHECKS PASSED");
  } else {
    console.log(`${failures} check(s) FAILED`);
  }
  process.exit(failures === 0 ? 0 : 1);
}

main();