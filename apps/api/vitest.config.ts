import { config as loadEnv } from "dotenv"
import { defineBaseConfig } from "@gibiverse/vitest-config/base"

loadEnv({ path: ".env.test", override: false })

export default defineBaseConfig({
  test: {
    include: ["test/unit/**/*.test.ts", "test/integration/**/*.test.ts"],
  },
})
