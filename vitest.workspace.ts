import { defineWorkspace } from "vitest/config";

export default defineWorkspace([
  {
    test: {
      name: "node",
      environment: "node",
      include: [
        "packages/*/test/**/*.test.ts",
        "apps/server/test/**/*.test.ts",
        "apps/mobile/src/**/*.test.ts",
        "apps/mobile/src/**/*.test.tsx",
      ],
      exclude: [".checkpoints/**", "**/node_modules/**", "**/dist/**"],
    },
  },
]);