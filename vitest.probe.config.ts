import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "node",
    environment: "node",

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
});
