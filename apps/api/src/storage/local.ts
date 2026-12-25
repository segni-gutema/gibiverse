import {
  copyFile,
  mkdir,
  open,
  readFile,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises"
import path from "node:path"
import {
  assertSafeStorageKey,
  formatContentDisposition,
  signHmacHex,
  verifyHmacHex,
} from "./signing.js"
import type {
  StorageCopyOptions,
  StorageDownloadUrlOptions,
  StorageHeadResult,
  StorageProvider,
  StorageUploadUrlOptions,
} from "./types.js"

const DEFAULT_URL_EXPIRES_SECONDS = 15 * 60

export type LocalStorageOptions = {
  basePath: string
  secret: string
}

type LocalObjectMeta = {
  contentType?: string
  contentDisposition?: string
}

export type LocalUploadSignatureParams = {
  key: string
  contentType: string
  contentLength: number
  expiresAt: number
  contentDisposition: string
}

export type LocalDownloadSignatureParams = {
  key: string
  disposition: "inline" | "attachment"
  fileName: string
  expiresAt: number
}

function buildUploadPayload(params: LocalUploadSignatureParams): string {
  return [
    "PUT",
    params.key,
    params.contentType,
    String(params.contentLength),
    String(params.expiresAt),
    params.contentDisposition,
  ].join("\n")
}

function buildDownloadPayload(params: LocalDownloadSignatureParams): string {
  return [
    "GET",
    params.key,
    params.disposition,
    params.fileName,
    String(params.expiresAt),
  ].join("\n")
}

export class LocalStorage implements StorageProvider {
  private readonly basePath: string
  private readonly secret: string

  constructor(options: LocalStorageOptions) {
    this.basePath = path.resolve(options.basePath)
    this.secret = options.secret
  }

  private resolveKeyPath(key: string): string {
    assertSafeStorageKey(key)
    const full = path.resolve(this.basePath, key)
    const baseWithSep = this.basePath.endsWith(path.sep)
      ? this.basePath
      : `${this.basePath}${path.sep}`
    if (full !== this.basePath && !full.startsWith(baseWithSep)) {
      throw new Error("Invalid storage key")
    }
    return full
  }

  private resolveMetaPath(key: string): string {
    return `${this.resolveKeyPath(key)}.meta.json`
  }

  private async readMeta(key: string): Promise<LocalObjectMeta> {
    try {
      const raw = await readFile(this.resolveMetaPath(key), "utf8")
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === "object") {
        const record = parsed as Record<string, unknown>
        return {
          contentType:
            typeof record.contentType === "string"
              ? record.contentType
              : undefined,
          contentDisposition:
            typeof record.contentDisposition === "string"
              ? record.contentDisposition
              : undefined,
        }
      }
      return {}
    } catch {
      return {}
    }
  }

  private async writeMeta(key: string, meta: LocalObjectMeta): Promise<void> {
    const metaPath = this.resolveMetaPath(key)
    await mkdir(path.dirname(metaPath), { recursive: true })
    await writeFile(metaPath, JSON.stringify(meta), "utf8")
  }

  async getUploadUrl(
    key: string,
    opts: StorageUploadUrlOptions
  ): Promise<string> {
    assertSafeStorageKey(key)
    const expiresIn = opts.expiresIn ?? DEFAULT_URL_EXPIRES_SECONDS
    const expiresAt = Math.floor(Date.now() / 1000) + expiresIn
    const contentDisposition =
      opts.contentDisposition ??
      formatContentDisposition("attachment", path.posix.basename(key))
    const signature = signHmacHex(
      this.secret,
      buildUploadPayload({
        key,
        contentType: opts.contentType,
        contentLength: opts.contentLength,
        expiresAt,
        contentDisposition,
      })
    )

    const params = new URLSearchParams({
      expires: String(expiresAt),
      contentType: opts.contentType,
      contentLength: String(opts.contentLength),
      disposition: contentDisposition,
      sig: signature,
    })
    return `/api/files/${encodeURIComponent(key)}?${params.toString()}`
  }

  verifyUploadSignature(
    params: LocalUploadSignatureParams,
    signature: string,
    nowSeconds = Math.floor(Date.now() / 1000)
  ): { ok: true } | { ok: false; reason: string } {
    if (!Number.isFinite(params.expiresAt) || params.expiresAt < nowSeconds) {
      return { ok: false, reason: "Upload URL expired" }
    }
    if (!verifyHmacHex(this.secret, buildUploadPayload(params), signature)) {
      return { ok: false, reason: "Invalid upload signature" }
    }
    return { ok: true }
  }

  async getDownloadUrl(
    key: string,
    opts?: StorageDownloadUrlOptions
  ): Promise<string> {
    assertSafeStorageKey(key)
    const expiresIn = opts?.expiresIn ?? DEFAULT_URL_EXPIRES_SECONDS
    const expiresAt = Math.floor(Date.now() / 1000) + expiresIn
    const disposition = opts?.disposition ?? "attachment"
    const fileName = opts?.fileName ?? path.posix.basename(key)
    const signature = signHmacHex(
      this.secret,
      buildDownloadPayload({
        key,
        disposition,
        fileName,
        expiresAt,
      })
    )

    const params = new URLSearchParams({
      expires: String(expiresAt),
      disposition,
      fileName,
      sig: signature,
    })
    return `/api/files/${encodeURIComponent(key)}?${params.toString()}`
  }

  verifyDownloadSignature(
    params: LocalDownloadSignatureParams,
    signature: string,
    nowSeconds = Math.floor(Date.now() / 1000)
  ): { ok: true } | { ok: false; reason: string } {
    if (!Number.isFinite(params.expiresAt) || params.expiresAt < nowSeconds) {
      return { ok: false, reason: "Download URL expired" }
    }
    if (!verifyHmacHex(this.secret, buildDownloadPayload(params), signature)) {
      return { ok: false, reason: "Invalid download signature" }
    }
    return { ok: true }
  }

  async head(key: string): Promise<StorageHeadResult | null> {
    const filePath = this.resolveKeyPath(key)
    try {
      const fileStat = await stat(filePath)
      const meta = await this.readMeta(key)
      return {
        size: fileStat.size,
        contentType: meta.contentType,
      }
    } catch {
      return null
    }
  }

  async copy(
    sourceKey: string,
    destinationKey: string,
    opts?: StorageCopyOptions
  ): Promise<void> {
    const sourcePath = this.resolveKeyPath(sourceKey)
    const destPath = this.resolveKeyPath(destinationKey)
    await mkdir(path.dirname(destPath), { recursive: true })
    await copyFile(sourcePath, destPath)

    const sourceMeta = await this.readMeta(sourceKey)
    await this.writeMeta(destinationKey, {
      contentType: opts?.contentType ?? sourceMeta.contentType,
      contentDisposition:
        opts?.contentDisposition ?? sourceMeta.contentDisposition,
    })
  }

  async delete(key: string): Promise<void> {
    const filePath = this.resolveKeyPath(key)
    try {
      await unlink(filePath)
    } catch {
      // missing key is a no-op
    }
    try {
      await unlink(this.resolveMetaPath(key))
    } catch {
      // missing meta is a no-op
    }
  }

  async readRange(key: string, start: number, end: number): Promise<Buffer> {
    if (start < 0 || end < start) {
      throw new Error("Invalid byte range")
    }
    const filePath = this.resolveKeyPath(key)
    const handle = await open(filePath, "r")
    try {
      const length = end - start + 1
      const buffer = Buffer.alloc(length)
      const { bytesRead } = await handle.read(buffer, 0, length, start)
      return buffer.subarray(0, bytesRead)
    } finally {
      await handle.close()
    }
  }

  async writeObject(
    key: string,
    data: Buffer,
    meta: LocalObjectMeta
  ): Promise<void> {
    const filePath = this.resolveKeyPath(key)
    await mkdir(path.dirname(filePath), { recursive: true })
    await writeFile(filePath, data)
    await this.writeMeta(key, meta)
  }

  async readObject(key: string): Promise<{
    size: number
    contentType: string
    contentDisposition?: string
    filePath: string
  } | null> {
    const filePath = this.resolveKeyPath(key)
    try {
      const fileStat = await stat(filePath)
      const meta = await this.readMeta(key)
      return {
        size: fileStat.size,
        contentType: meta.contentType ?? "application/octet-stream",
        contentDisposition: meta.contentDisposition,
        filePath,
      }
    } catch {
      return null
    }
  }

  async readObjectSlice(
    key: string,
    start: number,
    end: number
  ): Promise<Buffer> {
    return this.readRange(key, start, end)
  }

  buildContentDisposition(
    disposition: "inline" | "attachment",
    fileName: string
  ): string {
    return formatContentDisposition(disposition, fileName)
  }
}

export function isLocalStorage(
  storage: StorageProvider
): storage is LocalStorage {
  return storage instanceof LocalStorage
}
