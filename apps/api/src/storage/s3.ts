import { createHash, createHmac } from "node:crypto"
import path from "node:path"
import { assertSafeStorageKey, formatContentDisposition } from "./signing.js"
import type {
  StorageCopyOptions,
  StorageDownloadUrlOptions,
  StorageHeadResult,
  StorageProvider,
  StorageUploadUrlOptions,
} from "./types.js"

const DEFAULT_URL_EXPIRES_SECONDS = 15 * 60
const EMPTY_PAYLOAD_HASH =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"

export type S3StorageOptions = {
  endpoint: string
  bucket: string
  region: string
  accessKeyId: string
  secretAccessKey: string
  fetchFn?: typeof fetch
  now?: () => Date
}

function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex")
}

function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest()
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  )
}

function encodeObjectPath(bucket: string, key: string): string {
  const encodedKey = key
    .split("/")
    .map((segment) => encodeRfc3986(segment))
    .join("/")
  return `/${encodeRfc3986(bucket)}/${encodedKey}`
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, "")
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  }
}

function compareCodePoints(a: string, b: string): number {
  if (a < b) return -1
  if (a > b) return 1
  return 0
}

function buildCanonicalQuery(params: Array<[string, string]>): string {
  return params
    .map(([k, v]) => [encodeRfc3986(k), encodeRfc3986(v)] as const)
    .sort((a, b) =>
      a[0] === b[0]
        ? compareCodePoints(a[1], b[1])
        : compareCodePoints(a[0], b[0])
    )
    .map(([k, v]) => `${k}=${v}`)
    .join("&")
}

function deriveSigningKey(
  secretAccessKey: string,
  dateStamp: string,
  region: string
): Buffer {
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp)
  const kRegion = hmac(kDate, region)
  const kService = hmac(kRegion, "s3")
  return hmac(kService, "aws4_request")
}

/**
 * Vendor-neutral S3-compatible private-bucket adapter using AWS Signature v4.
 * Compatible with Backblaze B2, Railway Storage Buckets, and Tigris.
 */
export class S3Storage implements StorageProvider {
  private readonly endpoint: URL
  private readonly bucket: string
  private readonly region: string
  private readonly accessKeyId: string
  private readonly secretAccessKey: string
  private readonly fetchFn: typeof fetch
  private readonly now: () => Date

  constructor(options: S3StorageOptions) {
    this.endpoint = new URL(options.endpoint)
    this.bucket = options.bucket
    this.region = options.region
    this.accessKeyId = options.accessKeyId
    this.secretAccessKey = options.secretAccessKey
    this.fetchFn = options.fetchFn ?? fetch
    this.now = options.now ?? (() => new Date())
  }

  private get hostHeader(): string {
    return this.endpoint.host
  }

  private get baseOrigin(): string {
    return this.endpoint.origin
  }

  private presignUrl(
    method: "PUT" | "GET",
    key: string,
    expiresIn: number,
    extraQuery: Array<[string, string]>,
    extraHeaders: Record<string, string>
  ): string {
    assertSafeStorageKey(key)
    const { amzDate, dateStamp } = formatAmzDate(this.now())
    const credentialScope = `${dateStamp}/${this.region}/s3/aws4_request`
    const canonicalUri = encodeObjectPath(this.bucket, key)

    const headersLower: Record<string, string> = {
      host: this.hostHeader,
    }
    for (const [k, v] of Object.entries(extraHeaders)) {
      headersLower[k.toLowerCase()] = v.trim()
    }
    const sortedHeaderNames = Object.keys(headersLower).sort()
    const canonicalHeaders = sortedHeaderNames
      .map((name) => `${name}:${headersLower[name]}\n`)
      .join("")
    const signedHeaders = sortedHeaderNames.join(";")

    const queryParams: Array<[string, string]> = [
      ...extraQuery,
      ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
      ["X-Amz-Credential", `${this.accessKeyId}/${credentialScope}`],
      ["X-Amz-Date", amzDate],
      ["X-Amz-Expires", String(expiresIn)],
      ["X-Amz-SignedHeaders", signedHeaders],
    ]
    const canonicalQuery = buildCanonicalQuery(queryParams)

    const canonicalRequest = [
      method,
      canonicalUri,
      canonicalQuery,
      canonicalHeaders,
      signedHeaders,
      "UNSIGNED-PAYLOAD",
    ].join("\n")

    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join("\n")

    const signingKey = deriveSigningKey(
      this.secretAccessKey,
      dateStamp,
      this.region
    )
    const signature = createHmac("sha256", signingKey)
      .update(stringToSign)
      .digest("hex")

    return `${this.baseOrigin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`
  }

  private signHeaders(
    method: "HEAD" | "GET" | "PUT" | "DELETE",
    key: string,
    extraHeaders: Record<string, string> = {}
  ): { url: string; headers: Record<string, string> } {
    assertSafeStorageKey(key)
    const { amzDate, dateStamp } = formatAmzDate(this.now())
    const credentialScope = `${dateStamp}/${this.region}/s3/aws4_request`
    const canonicalUri = encodeObjectPath(this.bucket, key)

    const headersLower: Record<string, string> = {
      host: this.hostHeader,
      "x-amz-content-sha256": EMPTY_PAYLOAD_HASH,
      "x-amz-date": amzDate,
    }
    for (const [k, v] of Object.entries(extraHeaders)) {
      headersLower[k.toLowerCase()] = v.trim()
    }

    const sortedHeaderNames = Object.keys(headersLower).sort()
    const canonicalHeaders = sortedHeaderNames
      .map((name) => `${name}:${headersLower[name]}\n`)
      .join("")
    const signedHeaders = sortedHeaderNames.join(";")

    const canonicalRequest = [
      method,
      canonicalUri,
      "",
      canonicalHeaders,
      signedHeaders,
      EMPTY_PAYLOAD_HASH,
    ].join("\n")

    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join("\n")

    const signingKey = deriveSigningKey(
      this.secretAccessKey,
      dateStamp,
      this.region
    )
    const signature = createHmac("sha256", signingKey)
      .update(stringToSign)
      .digest("hex")

    const authHeader = `AWS4-HMAC-SHA256 Credential=${this.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`

    const requestHeaders: Record<string, string> = {
      ...extraHeaders,
      "x-amz-content-sha256": EMPTY_PAYLOAD_HASH,
      "x-amz-date": amzDate,
      Authorization: authHeader,
    }

    return {
      url: `${this.baseOrigin}${canonicalUri}`,
      headers: requestHeaders,
    }
  }

  async getUploadUrl(
    key: string,
    opts: StorageUploadUrlOptions
  ): Promise<string> {
    const expiresIn = opts.expiresIn ?? DEFAULT_URL_EXPIRES_SECONDS
    const signedHeaders: Record<string, string> = {
      "content-type": opts.contentType,
      "content-length": String(opts.contentLength),
    }
    if (opts.contentDisposition) {
      signedHeaders["content-disposition"] = opts.contentDisposition
    }
    return this.presignUrl("PUT", key, expiresIn, [], signedHeaders)
  }

  async getDownloadUrl(
    key: string,
    opts?: StorageDownloadUrlOptions
  ): Promise<string> {
    const expiresIn = opts?.expiresIn ?? DEFAULT_URL_EXPIRES_SECONDS
    const disposition = opts?.disposition ?? "attachment"
    const fileName = opts?.fileName ?? path.posix.basename(key)
    const contentDisposition = formatContentDisposition(disposition, fileName)
    return this.presignUrl(
      "GET",
      key,
      expiresIn,
      [["response-content-disposition", contentDisposition]],
      {}
    )
  }

  async head(key: string): Promise<StorageHeadResult | null> {
    const { url, headers } = this.signHeaders("HEAD", key)
    const res = await this.fetchFn(url, { method: "HEAD", headers })
    if (res.status === 404) return null
    if (!res.ok) {
      throw new Error(`S3 HEAD failed with status ${res.status}`)
    }
    const contentLength = Number(res.headers.get("content-length") ?? "0")
    const contentType = res.headers.get("content-type") ?? undefined
    return {
      size: Number.isFinite(contentLength) ? contentLength : 0,
      contentType,
    }
  }

  async copy(
    sourceKey: string,
    destinationKey: string,
    opts?: StorageCopyOptions
  ): Promise<void> {
    assertSafeStorageKey(sourceKey)
    const copySource = encodeObjectPath(this.bucket, sourceKey)
    const extraHeaders: Record<string, string> = {
      "x-amz-copy-source": copySource,
    }
    if (opts?.contentType || opts?.contentDisposition) {
      extraHeaders["x-amz-metadata-directive"] = "REPLACE"
      if (opts.contentType) {
        extraHeaders["content-type"] = opts.contentType
      }
      if (opts.contentDisposition) {
        extraHeaders["content-disposition"] = opts.contentDisposition
      }
    }
    const { url, headers } = this.signHeaders(
      "PUT",
      destinationKey,
      extraHeaders
    )
    const res = await this.fetchFn(url, { method: "PUT", headers })
    if (!res.ok) {
      throw new Error(`S3 COPY failed with status ${res.status}`)
    }
  }

  async delete(key: string): Promise<void> {
    const { url, headers } = this.signHeaders("DELETE", key)
    const res = await this.fetchFn(url, { method: "DELETE", headers })
    if (res.status === 404 || res.ok) return
    throw new Error(`S3 DELETE failed with status ${res.status}`)
  }

  async readRange(key: string, start: number, end: number): Promise<Buffer> {
    if (start < 0 || end < start) {
      throw new Error("Invalid byte range")
    }
    const { url, headers } = this.signHeaders("GET", key, {
      range: `bytes=${start}-${end}`,
    })
    const res = await this.fetchFn(url, { method: "GET", headers })
    if (!res.ok) {
      throw new Error(`S3 GET range failed with status ${res.status}`)
    }
    const arrayBuffer = await res.arrayBuffer()
    return Buffer.from(arrayBuffer)
  }
}
