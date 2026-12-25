import { parseEnv } from "../lib/env.js"
import { LocalStorage } from "./local.js"
import { S3Storage } from "./s3.js"
import type { StorageProvider } from "./types.js"

export type {
  StorageCopyOptions,
  StorageDownloadUrlOptions,
  StorageHeadResult,
  StorageProvider,
  StorageUploadUrlOptions,
} from "./types.js"
export { LocalStorage, isLocalStorage } from "./local.js"
export { S3Storage } from "./s3.js"
export {
  assertSafeStorageKey,
  formatContentDisposition,
  sanitizeFileName,
  signHmacHex,
  verifyHmacHex,
} from "./signing.js"

export function createStorage(
  source: NodeJS.ProcessEnv = process.env
): StorageProvider {
  const parsed = parseEnv(source)
  const { provider, localPath, s3 } = parsed.storage

  if (provider === "s3") {
    if (
      !s3.endpoint ||
      !s3.bucket ||
      !s3.region ||
      !s3.accessKeyId ||
      !s3.secretAccessKey
    ) {
      throw new Error(
        "S3_ENDPOINT, S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY must be set when STORAGE_PROVIDER=s3"
      )
    }
    return new S3Storage({
      endpoint: s3.endpoint,
      bucket: s3.bucket,
      region: s3.region,
      accessKeyId: s3.accessKeyId,
      secretAccessKey: s3.secretAccessKey,
    })
  }

  return new LocalStorage({
    basePath: localPath,
    secret: parsed.betterAuth.secret,
  })
}
