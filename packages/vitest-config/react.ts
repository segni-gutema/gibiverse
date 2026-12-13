import react from "@vitejs/plugin-react"
import { defineConfig, mergeConfig, type ViteUserConfig } from "vitest/config"
import { baseConfig } from "@gibiverse/vitest-config/base"

export const reactConfig = mergeConfig(
  baseConfig,
  defineConfig({
    plugins: [react()],
    test: {
      environment: "jsdom",
    },
  })
)

export function defineReactConfig(overrides: ViteUserConfig = {}) {
  return mergeConfig(reactConfig, defineConfig(overrides))
}

export default reactConfig
