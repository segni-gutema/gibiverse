import { config } from "@gibiverse/eslint-config/base"

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...config,
  {
    rules: {
      // Playwright requires object destructuring syntax in fixture/hook args
      "no-empty-pattern": "off",
    },
  },
  {
    ignores: ["playwright-report/**", "test-results/**"],
  },
]
