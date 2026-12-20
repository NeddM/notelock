import js from "@eslint/js";
import globals from "globals";
export default [
  { ignores: ["public/model.js"] },
  js.configs.recommended,
  {
    files: ["public/*.js"],
    ignores: ["public/sw.js"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["public/sw.js"],
    languageOptions: { globals: globals.serviceworker, sourceType: "script" },
  },
  {
    files: [
      "server.js",
      "gateway.js",
      "relay.js",
      "tests/**/*.js",
      "eslint.config.js",
    ],
    languageOptions: { globals: globals.nodeBuiltin },
  },
];
