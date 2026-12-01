import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

const noStorage = {
  name: "@/data/db",
  importNames: ["db", "GarageDB"],
  message: "Use the functions in src/data/cars, mods or settings instead.",
};

export default tseslint.config(
  { ignores: ["dist", "dev-dist", "node_modules"] },
  {
    files: ["src/**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    plugins: { "react-hooks": reactHooks },
    languageOptions: {
      globals: globals.browser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      ...reactHooks.configs.flat.recommended.rules,
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      // every promise is awaited or has its failure handled
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
    },
  },
  {
    // Storage stays behind src/data: screens and rules never talk to the database directly.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/data/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "dexie", message: "Use the functions in src/data instead." },
            { name: "dexie-react-hooks", message: "Use the hooks in src/data instead." },
          ],
          patterns: [{ group: ["**/data/db"], importNames: noStorage.importNames, message: noStorage.message }],
        },
      ],
    },
  },
  {
    // The rules in src/domain are plain TypeScript: no React, no storage, no screens.
    files: ["src/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "react",
                "react-dom",
                "dexie",
                "dexie-react-hooks",
                "**/data/**",
                "**/i18n/**",
                "i18next",
                "react-i18next",
                "**/lib/use-*",
                "**/features/**",
                "**/app/**",
                "**/components/**",
                "@/data",
                "@/features",
                "@/app",
                "@/components",
              ],
              message: "src/domain holds plain rules only.",
            },
          ],
        },
      ],
    },
  },
);
