import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it, onTestFinished } from "vitest"
import { LocalStorage } from "../../src/storage/local.js"
import { createStorage } from "../../src/storage/index.js"

async function createTempStorage() {
  const basePath = await mkdtemp(path.join(tmpdir(), "gibiverse-storage-"))
  onTestFinished(async () => {
    await rm(basePath, { recursive: true, force: true })
  })
  return {
    basePath,
    storage: new LocalStorage({ basePath }),
  }
}

describe("LocalStorage", () => {
  it("put stores a file and get returns its contents", async () => {
    const { storage } = await createTempStorage()
    const key = "cs201/exam-2024.pdf"
    const payload = Buffer.from("%PDF-1.4 exam content")
    const putResult = await storage.put(key, payload, {
      contentType: "application/pdf",
    })

    expect(putResult.key).toBe(key)
    expect(putResult.size).toBe(payload.byteLength)

    const got = await storage.get(key)
    expect(got).not.toBeNull()
    expect(got?.contentType).toBe("application/pdf")
    expect(got?.size).toBe(payload.byteLength)

    const reader = got!.stream.getReader()
    const chunks: Uint8Array[] = []
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
    }
    const body = Buffer.concat(chunks.map((c) => Buffer.from(c)))
    expect(body).toEqual(payload)
  })

  it("exists reflects put and delete; missing get returns null", async () => {
    const { storage } = await createTempStorage()
    const key = "math101/notes.docx"
    expect(await storage.exists(key)).toBe(false)
    expect(await storage.get(key)).toBeNull()

    await storage.put(key, Buffer.from("docx"), {
      contentType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    })
    expect(await storage.exists(key)).toBe(true)

    await storage.delete(key)
    expect(await storage.exists(key)).toBe(false)
    expect(await storage.get(key)).toBeNull()

    // delete of missing key is a no-op
    await storage.delete(key)
  })

  it("getUrl returns local /api/files path with disposition", async () => {
    const { storage } = await createTempStorage()
    const key = "cs201/exam-2024.pdf"
    const inlineUrl = await storage.getUrl(key, { disposition: "inline" })
    const attachmentUrl = await storage.getUrl(key, {
      disposition: "attachment",
    })

    expect(inlineUrl).toBe(
      `/api/files/${encodeURIComponent(key)}?disposition=inline`
    )
    expect(attachmentUrl).toBe(
      `/api/files/${encodeURIComponent(key)}?disposition=attachment`
    )
  })

  it("createStorage factory defaults to local filesystem provider", async () => {
    const { basePath } = await createTempStorage()
    const previous = process.env.STORAGE_PROVIDER
    const previousPath = process.env.STORAGE_LOCAL_PATH
    process.env.STORAGE_PROVIDER = "local"
    process.env.STORAGE_LOCAL_PATH = basePath

    onTestFinished(() => {
      if (previous === undefined) delete process.env.STORAGE_PROVIDER
      else process.env.STORAGE_PROVIDER = previous
      if (previousPath === undefined) delete process.env.STORAGE_LOCAL_PATH
      else process.env.STORAGE_LOCAL_PATH = previousPath
    })

    const provider = createStorage()
    const key = "factory/check.txt"
    await provider.put(key, Buffer.from("ok"), { contentType: "text/plain" })
    expect(await provider.exists(key)).toBe(true)
  })
})
