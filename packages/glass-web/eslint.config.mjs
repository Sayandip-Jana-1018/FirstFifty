import { defineConfig } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// The web app's rules (React, hooks, accessibility, TypeScript) for the shared glass package.
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // A library, not a Next app: there is no pages/ directory for this rule to check against.
    rules: { "@next/next/no-html-link-for-pages": "off" },
  },
]);
