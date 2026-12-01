import { LocalStorage } from "./local.js"
import { parseEnv } from "../lib/env.js"
import type { StorageProvider } from "./types.js"

export type { StorageProvider } from "./types.js"
export { LocalStorage } from "./local.js"

export function createStorage(): StorageProvider {
  const { provider, localPath } = parseEnv().storage

  if (provider === "s3") {
    throw new Error(
      "S3 storage provider is not implemented yet. Set STORAGE_PROVIDER=local."
    )
  }

  return new LocalStorage({ basePath: localPath })
}
