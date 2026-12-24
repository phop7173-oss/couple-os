import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/coverage/**",
      "**/.expo/**",
      "apps/mobile/expo-env.d.ts",
      "apps/mobile/.expo/**",
      // Generated house bundle (bundled Three.js + prototype HTML as string parts)
      // and the standalone prototype snapshot are not hand-written source.
      "apps/mobile/assets/house/**",
      "prototype/**",
    ],
  },
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
);
