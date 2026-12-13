import { execFileSync } from "node:child_process"
import { repoRoot, testServerEnv } from "./support/env.js"

export default async function globalSetup(): Promise<void> {
  if (!process.env.CI && !process.env.DATABASE_URL) {
    execFileSync("docker", ["compose", "up", "-d", "postgres-test", "--wait"], {
      cwd: repoRoot,
      stdio: "inherit",
    })
  }

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ...testServerEnv,
  }

  execFileSync(
    "pnpm",
    ["--filter", "@gibiverse/api", "exec", "drizzle-kit", "migrate"],
    {
      cwd: repoRoot,
      env,
      stdio: "inherit",
    }
  )

  execFileSync(
    "pnpm",
    ["--filter", "@gibiverse/api", "exec", "tsx", "src/db/seed.ts"],
    {
      cwd: repoRoot,
      env,
      stdio: "inherit",
    }
  )
}
