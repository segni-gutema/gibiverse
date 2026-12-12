import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { eq } from "drizzle-orm"
import { Hono } from "hono"
import { onTestFinished } from "vitest"
import db from "../../src/db/index.js"
import { courseMaterial } from "../../src/db/schema/course-material.js"
import { vote } from "../../src/db/schema/vote.js"
import { auth } from "../../src/lib/auth.js"
import { createCourseMaterials } from "../../src/modules/course-materials/index.js"
import { createCourseMaterialRoutes } from "../../src/routes/course-materials.js"
import { LocalStorage, type StorageProvider } from "../../src/storage/index.js"
import type { TestScope } from "./fixtures.js"

export async function createTempStorageDir(
  prefix = "gibiverse-cm-test-"
): Promise<string> {
  const storageDir = await mkdtemp(path.join(tmpdir(), prefix))
  onTestFinished(async () => {
    await rm(storageDir, { recursive: true, force: true })
  })
  return storageDir
}

export async function createIsolatedCourseMaterialApp(
  prefix = "gibiverse-cm-http-"
) {
  const storageDir = await createTempStorageDir(prefix)
  const storage = new LocalStorage({ basePath: storageDir })
  const courseMaterials = createCourseMaterials({ db, storage })

  const isolatedApp = new Hono()
    .on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw))
    .route(
      "/api/course-materials",
      createCourseMaterialRoutes({ courseMaterials })
    )

  return {
    app: isolatedApp,
    storageDir,
    storage,
    courseMaterials,
  }
}

export function trackCreatedCourseMaterial(id: string): void {
  onTestFinished(async () => {
    await db.delete(courseMaterial).where(eq(courseMaterial.id, id))
  })
}

export function pdfFile(options?: {
  name?: string
  size?: number
  data?: Buffer
}): {
  name: string
  size: number
  type: string
  data: Buffer
} {
  const data = options?.data ?? Buffer.from("%PDF-1.4 test content")
  return {
    name: options?.name ?? "midterm.pdf",
    size: options?.size ?? data.byteLength,
    type: "application/pdf",
    data,
  }
}

export async function seedVote(options: {
  scope: TestScope
  userId: string
  targetType: "question" | "answer"
  targetId: string
  value: 1 | -1
  label?: string
}): Promise<{ id: string }> {
  const id = options.scope.id(options.label ?? "vote")
  await db.insert(vote).values({
    id,
    userId: options.userId,
    targetType: options.targetType,
    targetId: options.targetId,
    value: options.value,
  })
  onTestFinished(async () => {
    await db.delete(vote).where(eq(vote.id, id))
  })
  return { id }
}

export class InMemoryStorage implements StorageProvider {
  private readonly store = new Map<
    string,
    { data: Buffer; contentType: string }
  >()

  async put(
    key: string,
    data: Buffer | ReadableStream<Uint8Array>,
    opts?: { contentType?: string }
  ) {
    const buffer = Buffer.isBuffer(data)
      ? data
      : await this.streamToBuffer(data)
    this.store.set(key, {
      data: buffer,
      contentType: opts?.contentType ?? "application/octet-stream",
    })
    return { key, size: buffer.byteLength }
  }

  async get(key: string) {
    const entry = this.store.get(key)
    if (!entry) return null
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(entry.data))
        controller.close()
      },
    })
    return {
      stream,
      contentType: entry.contentType,
      size: entry.data.byteLength,
    }
  }

  async delete(key: string) {
    this.store.delete(key)
  }

  async exists(key: string) {
    return this.store.has(key)
  }

  async getUrl(
    key: string,
    opts?: { expiresIn?: number; disposition?: "inline" | "attachment" }
  ) {
    return `/fake/${key}?disposition=${opts?.disposition ?? "inline"}`
  }

  has(key: string) {
    return this.store.has(key)
  }

  private async streamToBuffer(
    stream: ReadableStream<Uint8Array>
  ): Promise<Buffer> {
    const reader = stream.getReader()
    const chunks: Uint8Array[] = []
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
    }
    return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)))
  }
}
