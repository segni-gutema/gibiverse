import { execFileSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import dotenv from "dotenv"

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const apiRoot = path.resolve(currentDir, "../..")
const repoRoot = path.resolve(apiRoot, "../..")

/**
 * Ensures the ephemeral `postgres-test` Docker container is healthy and has
 * Drizzle migrations applied when running integration suites locally.
 * Skipped in CI or when `DATABASE_URL` is already explicitly provided.
 */
if (!process.env.CI && !process.env.DATABASE_URL) {
  const testEnvResult = dotenv.config({
    path: path.join(apiRoot, ".env.test"),
    processEnv: {},
  })

  const migrateEnv: NodeJS.ProcessEnv = {
    ...process.env,
    ...(testEnvResult.parsed ?? {}),
  }

  execFileSync("docker", ["compose", "up", "-d", "postgres-test", "--wait"], {
    cwd: repoRoot,
    stdio: "inherit",
  })

  execFileSync("pnpm", ["exec", "drizzle-kit", "migrate"], {
    cwd: apiRoot,
    env: migrateEnv,
    stdio: "inherit",
  })
}
