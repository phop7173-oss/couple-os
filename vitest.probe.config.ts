import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Node test probes for the whole workspace.
 *
 * The mobile app ships Flow sources (react-native, and packages that
 * re-export them such as react-native-safe-area-context and
 * expo-constants), which a node test runner cannot parse. Under test only,
 * those exact module specifiers resolve to node-safe passthrough stand-ins in
 * apps/mobile/src/testing — the Metro app bundle is untouched. Anchored
 * regexes keep subpath imports failing loudly instead of silently stubbed.
 */
const mobileTestStubs = fileURLToPath(new URL("./apps/mobile/src/testing/", import.meta.url));

// TEMPORARY CI diagnostic (remove after postgres job is green): the CI
// step uses the JSON reporter, so failures are invisible in annotations.
// Emit environment facts as a workflow annotation instead.
if (process.env.GITHUB_ACTIONS) {
  const diag = {
    testDbUrlSet: Boolean(process.env.TEST_DATABASE_URL),
    testDbUrlLen: process.env.TEST_DATABASE_URL?.length ?? 0,
    databaseUrlSet: Boolean(process.env.DATABASE_URL),
    node: process.version,
    cwd: process.cwd(),
    vitestBin: existsSync("node_modules/.bin/vitest"),
    dbNodeModules: existsSync("packages/db/node_modules")
      ? readdirSync("packages/db/node_modules")
      : null,
    rootNodeModulesSample: existsSync("node_modules")
      ? readdirSync("node_modules").slice(0, 8)
      : null,
  };
  console.log(`::error::DIAG ${JSON.stringify(diag)}`);
}

export default defineConfig({
  test: {
    name: "node",
    environment: "node",

    // The live PostgreSQL suites share one database and each runs
    // migrate() + table cleanup in beforeAll; in parallel they race
    // (concurrent CREATE TYPE, cross-suite deletes) and fail in CI.
    // Serialize files only when a live database is configured, so the
    // default suite keeps full parallelism.
    fileParallelism: !process.env.TEST_DATABASE_URL,

    // TEMPORARY CI diagnostic (remove after postgres job is green).
    globalSetup: process.env.GITHUB_ACTIONS
      ? ["./vitest.diag.global-setup.ts"]
      : undefined,

    include: [
      "packages/*/test/**/*.test.ts",
      "apps/server/test/**/*.test.ts",
      "apps/mobile/src/**/*.test.ts",
      "apps/mobile/src/**/*.test.tsx",
    ],

    exclude: [
      ".checkpoints/**",
      "**/node_modules/**",
      "**/dist/**",
    ],
  },

  resolve: {
    alias: [
      { find: /^react-native$/, replacement: `${mobileTestStubs}react-native.tsx` },
      {
        find: /^react-native-safe-area-context$/,
        replacement: `${mobileTestStubs}react-native-safe-area-context.tsx`,
      },
      { find: /^expo-constants$/, replacement: `${mobileTestStubs}expo-constants.ts` },
      { find: /^expo-image-picker$/, replacement: `${mobileTestStubs}expo-image-picker.ts` },
      { find: /^expo-video$/, replacement: `${mobileTestStubs}expo-video.ts` },
      { find: /^expo-clipboard$/, replacement: `${mobileTestStubs}expo-clipboard.ts` },
      { find: /^expo-file-system$/, replacement: `${mobileTestStubs}expo-file-system.ts` },
      { find: /^react-native-webrtc$/, replacement: `${mobileTestStubs}react-native-webrtc.ts` },
    ],
  },
});
