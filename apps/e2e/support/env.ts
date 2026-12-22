import path from "node:path"
import { fileURLToPath } from "node:url"
import dotenv from "dotenv"

const currentDir = path.dirname(fileURLToPath(import.meta.url))
export const repoRoot = path.resolve(currentDir, "../../..")
const apiTestEnvPath = path.resolve(repoRoot, "apps/api/.env.test")

dotenv.config({ path: apiTestEnvPath, override: false })

export const databaseUrl =
  process.env.DATABASE_URL ??
  "postgresql://postgres:test@localhost:5433/gibiverse"

export const webBaseUrl = "http://localhost:3000"
export const apiBaseUrl = "http://localhost:8787"
export const storageLocalPath = process.env.STORAGE_LOCAL_PATH
  ? path.resolve(repoRoot, "apps/api", process.env.STORAGE_LOCAL_PATH)
  : path.resolve(repoRoot, "apps/api/uploads")

export const testServerEnv: Record<string, string> = {
  DATABASE_URL: databaseUrl,
  BETTER_AUTH_SECRET:
    process.env.BETTER_AUTH_SECRET ?? "ci-test-secret-32-bytes-long-pad",
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? webBaseUrl,
  BETTER_AUTH_TRUSTED_ORIGINS:
    process.env.BETTER_AUTH_TRUSTED_ORIGINS ??
    "http://localhost:3000,http://localhost:3001,http://localhost:8787",
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID ?? "ci-test-google-client-id",
  GOOGLE_CLIENT_SECRET:
    process.env.GOOGLE_CLIENT_SECRET ?? "ci-test-google-client-secret",
  API_URL: apiBaseUrl,
  STORAGE_LOCAL_PATH: storageLocalPath,
  EMAIL_PROVIDER: "sink",
}
