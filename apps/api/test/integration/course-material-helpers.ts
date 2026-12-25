import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { eq } from "drizzle-orm"
import { Hono } from "hono"
import { onTestFinished } from "vitest"
import db from "../../src/db/index.js"
import { courseMaterial } from "../../src/db/schema/course-material.js"
import { auth } from "../../src/lib/auth.js"
import { env } from "../../src/lib/env.js"
import { createCourseMaterials } from "../../src/modules/course-materials/index.js"
import { createCourseMaterialRoutes } from "../../src/routes/course-materials.js"
import { createFileRoutes } from "../../src/routes/files.js"
import { LocalStorage, type StorageProvider } from "../../src/storage/index.js"
import type {
  StorageCopyOptions,
  StorageDownloadUrlOptions,
  StorageHeadResult,
  StorageUploadUrlOptions,
} from "../../src/storage/types.js"

export const TEST_SIGNING_SECRET = env.betterAuth.secret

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
  prefix = "gibiverse-cm-http-",
  options?: { storage?: StorageProvider }
) {
  const storageDir = await createTempStorageDir(prefix)
  const storage =
    options?.storage ??
    new LocalStorage({
      basePath: storageDir,
      secret: TEST_SIGNING_SECRET,
    })
  const courseMaterials = createCourseMaterials({
    db,
    storage,
    signingSecret: TEST_SIGNING_SECRET,
  })

  const isolatedApp = new Hono()
    .on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw))
    .route(
      "/api/course-materials",
      createCourseMaterialRoutes({ courseMaterials })
    )
    .route("/api/files", createFileRoutes({ storage }))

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

export async function uploadMaterialViaPresignedFlow(params: {
  app: Hono
  cookie: string
  title: string
  courseId: string
  courseMaterialType: string
  academicPeriod: string
  fileName: string
  mimeType: string
  data: Buffer
}) {
  const intentRes = await params.app.request(
    "/api/course-materials/upload-intent",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: params.cookie,
      },
      body: JSON.stringify({
        title: params.title,
        courseId: params.courseId,
        courseMaterialType: params.courseMaterialType,
        academicPeriod: params.academicPeriod,
        fileName: params.fileName,
        mimeType: params.mimeType,
        fileSize: params.data.byteLength,
      }),
    }
  )
  if (!intentRes.ok) {
    throw new Error(`upload-intent failed with ${intentRes.status}`)
  }
  const intent = (await intentRes.json()) as {
    uploadUrl: string
    uploadToken: string
    expiresAt: string
  }

  // No session cookie sent to presigned PUT URL (parity with S3/B2)
  const putRes = await params.app.request(intent.uploadUrl, {
    method: "PUT",
    headers: {
      "content-type": params.mimeType,
      "content-length": String(params.data.byteLength),
    },
    body: new Uint8Array(params.data),
  })
  if (!putRes.ok) {
    throw new Error(`presigned PUT failed with ${putRes.status}`)
  }

  const confirmRes = await params.app.request("/api/course-materials", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: params.cookie,
    },
    body: JSON.stringify({
      uploadToken: intent.uploadToken,
      title: params.title,
      courseId: params.courseId,
      courseMaterialType: params.courseMaterialType,
      academicPeriod: params.academicPeriod,
    }),
  })

  return { intent, putRes, confirmRes }
}

export class InMemoryStorage implements StorageProvider {
  private readonly store = new Map<
    string,
    { data: Buffer; contentType: string; contentDisposition?: string }
  >()

  seed(
    key: string,
    data: Buffer,
    opts?: { contentType?: string; contentDisposition?: string }
  ): void {
    this.store.set(key, {
      data,
      contentType: opts?.contentType ?? "application/octet-stream",
      contentDisposition: opts?.contentDisposition,
    })
  }

  async getUploadUrl(
    key: string,
    opts: StorageUploadUrlOptions
  ): Promise<string> {
    return `/fake-upload/${encodeURIComponent(key)}?contentType=${encodeURIComponent(opts.contentType)}&contentLength=${opts.contentLength}`
  }

  async head(key: string): Promise<StorageHeadResult | null> {
    const entry = this.store.get(key)
    if (!entry) return null
    return {
      size: entry.data.byteLength,
      contentType: entry.contentType,
    }
  }

  async getDownloadUrl(
    key: string,
    opts?: StorageDownloadUrlOptions
  ): Promise<string> {
    return `/fake-download/${encodeURIComponent(key)}?disposition=${opts?.disposition ?? "attachment"}&fileName=${encodeURIComponent(opts?.fileName ?? key)}`
  }

  async copy(
    sourceKey: string,
    destinationKey: string,
    opts?: StorageCopyOptions
  ): Promise<void> {
    const entry = this.store.get(sourceKey)
    if (!entry) {
      throw new Error(`Missing source key: ${sourceKey}`)
    }
    this.store.set(destinationKey, {
      data: Buffer.from(entry.data),
      contentType: opts?.contentType ?? entry.contentType,
      contentDisposition: opts?.contentDisposition ?? entry.contentDisposition,
    })
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key)
  }

  async readRange(key: string, start: number, end: number): Promise<Buffer> {
    const entry = this.store.get(key)
    if (!entry) {
      throw new Error(`Missing key: ${key}`)
    }
    return entry.data.subarray(start, end + 1)
  }

  has(key: string): boolean {
    return this.store.has(key)
  }
}
