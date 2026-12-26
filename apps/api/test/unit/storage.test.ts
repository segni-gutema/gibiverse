import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it, onTestFinished } from "vitest"
import { LocalStorage } from "../../src/storage/local.js"
import { createStorage } from "../../src/storage/index.js"
import { S3Storage } from "../../src/storage/s3.js"

const TEST_SECRET = "test-signing-secret-32-bytes-long!"

async function createTempStorage() {
  const basePath = await mkdtemp(path.join(tmpdir(), "gibiverse-storage-"))
  onTestFinished(async () => {
    await rm(basePath, { recursive: true, force: true })
  })
  return {
    basePath,
    storage: new LocalStorage({ basePath, secret: TEST_SECRET }),
  }
}

describe("LocalStorage", () => {
  it("supports writeObject, head, readRange, copy, and delete", async () => {
    const { storage } = await createTempStorage()
    const pendingKey = "pending/course-materials/stu1/up1/exam.pdf"
    const canonicalKey = "course-materials/cm1/exam.pdf"
    const payload = Buffer.from("%PDF-1.4 exam content bytes")

    expect(await storage.head(pendingKey)).toBeNull()

    await storage.writeObject(pendingKey, payload, {
      contentType: "application/pdf",
      contentDisposition: 'attachment; filename="exam.pdf"',
    })

    const head = await storage.head(pendingKey)
    expect(head).toEqual({
      size: payload.byteLength,
      contentType: "application/pdf",
    })

    const magic = await storage.readRange(pendingKey, 0, 4)
    expect(magic.toString("utf8")).toBe("%PDF-")

    await storage.copy(pendingKey, canonicalKey, {
      contentType: "application/pdf",
      contentDisposition: 'attachment; filename="exam.pdf"',
    })
    expect(await storage.head(canonicalKey)).toEqual({
      size: payload.byteLength,
      contentType: "application/pdf",
    })

    await storage.delete(pendingKey)
    expect(await storage.head(pendingKey)).toBeNull()
    expect(await storage.head(canonicalKey)).not.toBeNull()

    // delete of missing key is a no-op
    await storage.delete(pendingKey)
  })

  it("signs and verifies upload and download URLs with HMAC and expiry", async () => {
    const { storage } = await createTempStorage()
    const key = "pending/course-materials/stu1/up1/exam.pdf"

    const uploadUrl = await storage.getUploadUrl(key, {
      contentType: "application/pdf",
      contentLength: 42,
      expiresIn: 900,
      contentDisposition: 'attachment; filename="exam.pdf"',
    })
    const uploadParsed = new URL(uploadUrl, "http://localhost")
    const uploadExpires = Number(uploadParsed.searchParams.get("expires"))
    const uploadSig = uploadParsed.searchParams.get("sig") ?? ""

    expect(
      storage.verifyUploadSignature(
        {
          key,
          contentType: "application/pdf",
          contentLength: 42,
          expiresAt: uploadExpires,
          contentDisposition: 'attachment; filename="exam.pdf"',
        },
        uploadSig
      )
    ).toEqual({ ok: true })

    expect(
      storage.verifyUploadSignature(
        {
          key,
          contentType: "application/pdf",
          contentLength: 99,
          expiresAt: uploadExpires,
          contentDisposition: 'attachment; filename="exam.pdf"',
        },
        uploadSig
      ).ok
    ).toBe(false)

    expect(
      storage.verifyUploadSignature(
        {
          key,
          contentType: "application/pdf",
          contentLength: 42,
          expiresAt: uploadExpires,
          contentDisposition: 'attachment; filename="exam.pdf"',
        },
        uploadSig,
        uploadExpires + 1
      ).ok
    ).toBe(false)

    const downloadUrl = await storage.getDownloadUrl(key, {
      expiresIn: 900,
      disposition: "inline",
      fileName: "exam.pdf",
    })
    const downloadParsed = new URL(downloadUrl, "http://localhost")
    expect(downloadParsed.searchParams.get("disposition")).toBe("inline")
    expect(downloadParsed.searchParams.get("fileName")).toBe("exam.pdf")
    expect(
      storage.verifyDownloadSignature(
        {
          key,
          disposition: "inline",
          fileName: "exam.pdf",
          expiresAt: Number(downloadParsed.searchParams.get("expires")),
        },
        downloadParsed.searchParams.get("sig") ?? ""
      )
    ).toEqual({ ok: true })
  })

  it("createStorage factory defaults to LocalStorage and selects S3Storage when configured", async () => {
    const { basePath } = await createTempStorage()
    const localProvider = createStorage({
      STORAGE_PROVIDER: "local",
      STORAGE_LOCAL_PATH: basePath,
      BETTER_AUTH_SECRET: TEST_SECRET,
    })
    expect(localProvider).toBeInstanceOf(LocalStorage)

    const s3Provider = createStorage({
      STORAGE_PROVIDER: "s3",
      S3_ENDPOINT: "https://s3.us-west-004.backblazeb2.com",
      S3_BUCKET: "gibiverse-private",
      S3_REGION: "us-west-004",
      S3_ACCESS_KEY_ID: "key-id",
      S3_SECRET_ACCESS_KEY: "secret-key",
    })
    expect(s3Provider).toBeInstanceOf(S3Storage)
  })
})

describe("S3Storage", () => {
  it("generates SigV4 presigned upload and download URLs with disposition override", async () => {
    const storage = new S3Storage({
      endpoint: "https://s3.us-west-004.backblazeb2.com",
      bucket: "gibiverse-private",
      region: "us-west-004",
      accessKeyId: "AKIAEXAMPLE",
      secretAccessKey: "SECRETEXAMPLE",
      now: () => new Date("2026-12-22T12:00:00.000Z"),
    })

    const uploadUrl = await storage.getUploadUrl(
      "pending/course-materials/u1/up1/notes.pdf",
      {
        contentType: "application/pdf",
        contentLength: 1234,
        expiresIn: 900,
        contentDisposition: 'attachment; filename="notes.pdf"',
      }
    )
    const uploadParsed = new URL(uploadUrl)
    expect(uploadParsed.origin).toBe("https://s3.us-west-004.backblazeb2.com")
    expect(uploadParsed.pathname).toBe(
      "/gibiverse-private/pending/course-materials/u1/up1/notes.pdf"
    )
    expect(uploadParsed.searchParams.get("X-Amz-Algorithm")).toBe(
      "AWS4-HMAC-SHA256"
    )
    expect(uploadParsed.searchParams.get("X-Amz-SignedHeaders")).toContain(
      "content-length"
    )
    expect(uploadParsed.searchParams.get("X-Amz-Signature")).toMatch(
      /^[a-f0-9]{64}$/
    )

    const downloadUrl = await storage.getDownloadUrl(
      "course-materials/cm1/notes.pdf",
      {
        disposition: "inline",
        fileName: 'My "Notes".pdf',
        expiresIn: 900,
      }
    )
    const downloadParsed = new URL(downloadUrl)
    expect(
      downloadParsed.searchParams.get("response-content-disposition")
    ).toBe('inline; filename="My \\"Notes\\".pdf"')
    // AWS SigV4 requires ASCII/code-point sorting (uppercase "X" before lowercase "r")
    const paramKeys = Array.from(downloadParsed.searchParams.keys())
    expect(paramKeys).toEqual([
      "X-Amz-Algorithm",
      "X-Amz-Credential",
      "X-Amz-Date",
      "X-Amz-Expires",
      "X-Amz-SignedHeaders",
      "response-content-disposition",
      "X-Amz-Signature",
    ])
  })
})
