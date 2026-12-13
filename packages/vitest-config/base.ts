import { defineConfig, mergeConfig, type ViteUserConfig } from "vitest/config"

export const baseConfig = defineConfig({
  test: {
    sequence: {
      shuffle: true,
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "html"],
    },
  },
})

export function defineBaseConfig(overrides: ViteUserConfig = {}) {
  return mergeConfig(baseConfig, defineConfig(overrides))
}

export default baseConfig
