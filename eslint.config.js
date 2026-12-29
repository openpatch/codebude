// Only what finds mistakes; how the code is laid out is not checked.
import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["**/dist/", "**/build/", "**/out/", "**/node_modules/", "**/downloads/", "data/", ".cache/", "scratch-for-java/", "playground/examples/", "playground/playground/", "platform/server/src/web/examples/"] },
  { linterOptions: { reportUnusedDisableDirectives: "error" } },
  {
    files: ["**/*.js", "**/*.mjs", "**/*.cjs"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: { ...globals.browser, ...globals.worker, ...globals.node } },
    rules: {
      ...js.configs.recommended.rules,
      // these are written like this on purpose
      "no-control-regex": "off",
      "no-regex-spaces": "off",
      "no-cond-assign": "off",
      "require-yield": "off",
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-unused-vars": ["error", { args: "after-used", argsIgnorePattern: "^_", ignoreRestSiblings: true, caughtErrors: "none" }],
      "no-var": "error",
      "prefer-const": ["error", { destructuring: "all" }],
      eqeqeq: ["error", "always", { null: "ignore" }],
    },
  },
  {
    // the pages of the tests have these
    files: ["playground/**"],
    languageOptions: { globals: { play: "readonly", told: "readonly", codebudePlayer: "readonly" } },
  },
  {
    // the programs that the compiler writes use its names, and Java's rules for numbers
    files: ["packages/jaja/src/runtime.js"],
    rules: { "no-unused-vars": "off", "prefer-const": "off", "no-loss-of-precision": "off", eqeqeq: "off" },
  },
];
