// TEMPORARY CI diagnostic (remove after postgres job is green).
export default async function diagGlobalSetup(): Promise<void> {
  if (!process.env.GITHUB_ACTIONS) return;
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    console.log("::error::DIAG-GLOBAL TEST_DATABASE_URL missing");
    return;
  }
  try {
    const { Pool } = await import("pg").catch(
      // @ts-expect-error temporary diagnostic fallback path
      () => import("./packages/db/node_modules/pg/lib/index.js"),
    );
    const pool = new Pool({ connectionString: url });
    const version = await pool.query("SHOW server_version");
    const tables = await pool.query(
      "SELECT schemaname || '.' || tablename AS t FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema') ORDER BY 1",
    );
    const counts = await pool.query(
      "SELECT (SELECT count(*) FROM couples) AS couples, (SELECT count(*) FROM dates) AS dates, (SELECT count(*) FROM movie_dates) AS movie_dates",
    );
    console.log(
      `::error::DIAG-GLOBAL ${JSON.stringify({
        version: version.rows[0],
        tables: tables.rows.map((r: { t: string }) => r.t),
        counts: counts.rows[0],
      })}`,
    );
    await pool.end();
  } catch (error) {
    console.log(
      `::error::DIAG-GLOBAL-ERROR ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`,
    );
  }
}

// diag trigger
