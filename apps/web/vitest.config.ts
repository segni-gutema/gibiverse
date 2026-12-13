import path from "node:path"
import { fileURLToPath } from "node:url"
import { defineReactConfig } from "@gibiverse/vitest-config/react"

const rootDir = path.dirname(fileURLToPath(import.meta.url))

export default defineReactConfig({
  oxc: {
    jsx: {
      runtime: "automatic",
    },
  },
  resolve: {
    alias: {
      "@": rootDir,
      "@gibiverse/api-client": path.resolve(
        rootDir,
        "../../packages/api-client/src/index.ts"
      ),
      "@gibiverse/ui": path.resolve(rootDir, "../../packages/ui/src"),
    },
  },
  test: {
    setupFiles: ["./test/setup.ts"],
    include: ["test/**/*.test.{ts,tsx}"],
  },
})
