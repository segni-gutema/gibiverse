import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import {
  MAX_ATTACHMENT_SIZE_BYTES,
  MAX_ATTACHMENTS_PER_TARGET,
} from "@gibiverse/shared/types"
import { createApp } from "../../src/app.js"
import db from "../../src/db/index.js"
import { qaAttachment } from "../../src/db/schema/qa-attachment.js"
import { answer, question } from "../../src/db/schema/question.js"
import { createQa } from "../../src/modules/qa/index.js"
import { signUploadToken } from "../../src/modules/course-materials/upload-token.js"
import { LocalStorage, type StorageProvider } from "../../src/storage/index.js"
import {
  createTempStorageDir,
  TEST_SIGNING_SECRET,
} from "./course-material-helpers.js"
import {
  createAuthenticatedStudent,
  createTestScope,
  seedAcademicHierarchy,
  seedQuestion,
  seedStudent,
} from "./fixtures.js"
import { registerQuestionCleanup } from "./qa-helpers.js"

const BASE_NOW = Date.now()

const PNG_DATA = Buffer.from("fake-png-image-bytes")
const JPEG_DATA = Buffer.from("fake-jpeg-image-bytes")
const WEBP_DATA = Buffer.from("fake-webp-image-bytes")

async function createIsolatedQaApp(prefix: string) {
  const storageDir = await createTempStorageDir(prefix)
  const storage = new LocalStorage({
    basePath: storageDir,
    secret: TEST_SIGNING_SECRET,
  })
  const isolatedApp = createApp({ storage })
  return { app: isolatedApp, storage, storageDir }
}

function extractUploadKey(uploadUrl: string): string {
  const parsed = new URL(uploadUrl, "http://localhost")
  const prefix = "/api/files/"
  expect(parsed.pathname.startsWith(prefix)).toBe(true)
  return decodeURIComponent(parsed.pathname.slice(prefix.length))
}

async function createUploadIntent(
  app: ReturnType<typeof createApp>,
  cookie: string,
  input: { fileName: string; mimeType: string; fileSize: number }
) {
  const res = await app.request("/api/questions/attachments/upload-intent", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie,
    },
    body: JSON.stringify(input),
  })
  expect(res.status).toBe(200)
  return (await res.json()) as {
    uploadUrl: string
    uploadToken: string
    expiresAt: string
  }
}

async function uploadToSignedUrl(
  app: ReturnType<typeof createApp>,
  uploadUrl: string,
  data: Buffer,
  contentType: string
) {
  const res = await app.request(uploadUrl, {
    method: "PUT",
    headers: {
      "content-type": contentType,
      "content-length": String(data.byteLength),
    },
    body: new Uint8Array(data),
  })
  expect(res.status).toBe(200)
}

async function uploadAttachmentFixture(params: {
  app: ReturnType<typeof createApp>
  cookie: string
  fileName: string
  mimeType: string
  data: Buffer
}) {
  const intent = await createUploadIntent(params.app, params.cookie, {
    fileName: params.fileName,
    mimeType: params.mimeType,
    fileSize: params.data.byteLength,
  })
  const pendingKey = extractUploadKey(intent.uploadUrl)
  await uploadToSignedUrl(
    params.app,
    intent.uploadUrl,
    params.data,
    params.mimeType
  )
  return { intent, pendingKey }
}

describe("Q&A Attachment upload intent and creation flow", () => {
  it("requires authentication for upload-intent", async () => {
    const { app } = await createIsolatedQaApp("gibiverse-qa-unauth-")
    const res = await app.request("/api/questions/attachments/upload-intent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        fileName: "diagram.png",
        mimeType: "image/png",
        fileSize: 1024,
      }),
    })
    expect(res.status).toBe(401)
  })

  it("issues a signed pending upload intent with the 15-minute URL expiry", async () => {
    const { app } = await createIsolatedQaApp("gibiverse-qa-intent-")
    const scope = createTestScope("qa_attach_intent")
    const student = await createAuthenticatedStudent({
      scope,
      label: "student",
    })

    const before = Date.now()
    const res = await app.request("/api/questions/attachments/upload-intent", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        fileName: "Circuit Diagram.PNG",
        mimeType: "image/png",
        fileSize: 1024,
      }),
    })
    const after = Date.now()
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      uploadUrl: string
      uploadToken: string
      expiresAt: string
    }
    expect(typeof body.uploadUrl).toBe("string")
    expect(typeof body.uploadToken).toBe("string")
    expect(body.uploadToken.split(".")).toHaveLength(2)

    const pendingKey = extractUploadKey(body.uploadUrl)
    expect(
      pendingKey.startsWith(`pending/qa-attachments/${student.userId}/`)
    ).toBe(true)
    expect(pendingKey).toMatch(/\/Circuit_Diagram\.PNG$/)
    expect(pendingKey).not.toContain("..")

    const parsedUrl = new URL(body.uploadUrl, "http://localhost")
    expect(parsedUrl.searchParams.get("contentType")).toBe("image/png")
    expect(parsedUrl.searchParams.get("contentLength")).toBe("1024")

    const expiresAt = Date.parse(body.expiresAt)
    expect(expiresAt).toBeGreaterThanOrEqual(before + 14 * 60 * 1000)
    expect(expiresAt).toBeLessThanOrEqual(after + 16 * 60 * 1000)
  })

  it("rejects SVG, GIF, mismatched MIME, empty, and oversized upload intents", async () => {
    const { app } = await createIsolatedQaApp("gibiverse-qa-intent-invalid-")
    const scope = createTestScope("qa_attach_intent_invalid")
    const student = await createAuthenticatedStudent({
      scope,
      label: "student",
    })

    const invalidPayloads = [
      { fileName: "icon.svg", mimeType: "image/svg+xml", fileSize: 100 },
      { fileName: "anim.gif", mimeType: "image/gif", fileSize: 100 },
      { fileName: "diagram.png", mimeType: "image/jpeg", fileSize: 100 },
      { fileName: "diagram.png", mimeType: "image/png", fileSize: 0 },
      {
        fileName: "diagram.png",
        mimeType: "image/png",
        fileSize: MAX_ATTACHMENT_SIZE_BYTES + 1,
      },
      { fileName: "diagram.png", mimeType: "image/png", fileSize: 12.5 },
    ]

    for (const payload of invalidPayloads) {
      const res = await app.request(
        "/api/questions/attachments/upload-intent",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: student.cookie,
          },
          body: JSON.stringify(payload),
        }
      )
      expect(res.status, JSON.stringify(payload)).toBe(400)
    }
  })

  it("promotes Question attachments, embeds presigned inline URLs only on detail, and exposes count on list", async () => {
    const { app, storage } = await createIsolatedQaApp(
      "gibiverse-qa-question-attach-"
    )
    const scope = createTestScope("qa_attach_question")
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "QAA",
    })
    const student = await createAuthenticatedStudent({ scope, label: "asker" })

    const png = await uploadAttachmentFixture({
      app,
      cookie: student.cookie,
      fileName: "circuit-diagram.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })
    const jpeg = await uploadAttachmentFixture({
      app,
      cookie: student.cookie,
      fileName: "breadboard.jpg",
      mimeType: "image/jpeg",
      data: JPEG_DATA,
    })

    const createRes = await app.request("/api/questions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        courseId: academic.courseId,
        title: "How do I wire this circuit?",
        body: "See the attached diagrams.",
        attachments: [
          {
            uploadToken: png.intent.uploadToken,
            altText: "  Circuit diagram  ",
          },
          { uploadToken: jpeg.intent.uploadToken, altText: "   " },
        ],
      }),
    })
    expect(createRes.status).toBe(201)
    const created = (await createRes.json()) as { id: string }
    registerQuestionCleanup(created.id)

    const rows = await db
      .select()
      .from(qaAttachment)
      .where(eq(qaAttachment.questionId, created.id))
      .orderBy(qaAttachment.sortOrder)
    expect(rows).toHaveLength(2)
    expect(rows[0]?.filePath).toMatch(
      new RegExp(
        `^qa-attachments/question/${created.id}/[^/]+/circuit-diagram\\.png$`
      )
    )
    expect(rows[0]?.fileName).toBe("circuit-diagram.png")
    expect(rows[0]?.mimeType).toBe("image/png")
    expect(rows[0]?.fileSize).toBe(PNG_DATA.byteLength)
    expect(rows[0]?.altText).toBe("Circuit diagram")
    expect(rows[0]?.sortOrder).toBe(0)
    expect(rows[1]?.mimeType).toBe("image/jpeg")
    expect(rows[1]?.altText).toBeNull()
    expect(rows[1]?.sortOrder).toBe(1)

    expect(await storage.head(png.pendingKey)).toBeNull()
    expect(await storage.head(jpeg.pendingKey)).toBeNull()
    expect(await storage.head(rows[0]!.filePath)).toEqual({
      size: PNG_DATA.byteLength,
      contentType: "image/png",
    })

    let downloadUrlCalls = 0
    const originalGetDownloadUrl = storage.getDownloadUrl.bind(storage)
    storage.getDownloadUrl = async (...args) => {
      downloadUrlCalls += 1
      return originalGetDownloadUrl(...args)
    }

    const detailRes = await app.request(`/api/questions/${created.id}`)
    expect(detailRes.status).toBe(200)
    const detail = (await detailRes.json()) as {
      id: string
      attachments: Array<{
        id: string
        url: string
        expiresAt: string
        mimeType: string
        fileSize: number
        altText: string | null
        sortOrder: number
        questionId?: string
        answerId?: string
      }>
    }
    expect(detail.attachments).toHaveLength(2)
    expect(detail.attachments[0]?.id).toBe(rows[0]!.id)
    expect(detail.attachments[0]?.altText).toBe("Circuit diagram")
    expect(detail.attachments[0]?.sortOrder).toBe(0)
    expect(detail.attachments[1]?.altText).toBeNull()
    expect(detail.attachments[0]).not.toHaveProperty("questionId")
    expect(detail.attachments[0]).not.toHaveProperty("answerId")

    const firstAttachment = detail.attachments[0]!
    const url = new URL(firstAttachment.url, "http://localhost")
    expect(url.searchParams.get("disposition")).toBe("inline")
    const detailExpires = Date.parse(firstAttachment.expiresAt)
    expect(detailExpires).toBeGreaterThanOrEqual(BASE_NOW + 14 * 60 * 1000)
    expect(detailExpires).toBeLessThanOrEqual(Date.now() + 16 * 60 * 1000)

    const downloadRes = await app.request(firstAttachment.url)
    expect(downloadRes.status).toBe(200)
    expect(downloadRes.headers.get("content-type")).toBe("image/png")
    expect(downloadRes.headers.get("content-disposition")).toContain("inline")
    expect(Buffer.from(await downloadRes.arrayBuffer())).toEqual(PNG_DATA)
    expect(downloadUrlCalls).toBe(2)

    downloadUrlCalls = 0
    const listRes = await app.request(
      `/api/questions?courseId=${encodeURIComponent(academic.courseId)}`
    )
    expect(listRes.status).toBe(200)
    const listBody = (await listRes.json()) as {
      items: Array<Record<string, unknown>>
    }
    const listed = listBody.items.find((item) => item.id === created.id)
    expect(listed?.attachmentCount).toBe(2)
    expect(listed).not.toHaveProperty("attachments")
    expect(listed).not.toHaveProperty("url")
    expect(JSON.stringify(listBody)).not.toContain("/api/files/")
    expect(downloadUrlCalls).toBe(0)
  })

  it("supports attachments on Answers and returns them under the Answer detail with blank alt normalized to null", async () => {
    const { app, storage } = await createIsolatedQaApp(
      "gibiverse-qa-answer-attach-"
    )
    const scope = createTestScope("qa_attach_answer")
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "QAB",
    })
    const author = await seedStudent({ scope, label: "author" })
    const responder = await createAuthenticatedStudent({
      scope,
      label: "responder",
      name: "Responder Student",
    })
    const seededQuestion = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.id,
    })

    const webp = await uploadAttachmentFixture({
      app,
      cookie: responder.cookie,
      fileName: "solution.webp",
      mimeType: "image/webp",
      data: WEBP_DATA,
    })

    const answerRes = await app.request(
      `/api/questions/${seededQuestion.id}/answers`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: responder.cookie,
        },
        body: JSON.stringify({
          body: "See my working below.",
          attachments: [
            {
              uploadToken: webp.intent.uploadToken,
              altText: "   ",
            },
          ],
        }),
      }
    )
    expect(answerRes.status).toBe(201)
    const createdAnswer = (await answerRes.json()) as { id: string }

    const rows = await db
      .select()
      .from(qaAttachment)
      .where(eq(qaAttachment.answerId, createdAnswer.id))
    expect(rows).toHaveLength(1)
    expect(rows[0]?.questionId).toBeNull()
    expect(rows[0]?.filePath).toMatch(
      new RegExp(
        `^qa-attachments/answer/${createdAnswer.id}/[^/]+/solution\\.webp$`
      )
    )
    expect(rows[0]?.altText).toBeNull()
    expect(await storage.head(webp.pendingKey)).toBeNull()

    const detailRes = await app.request(`/api/questions/${seededQuestion.id}`)
    expect(detailRes.status).toBe(200)
    const detail = (await detailRes.json()) as {
      attachments: Array<Record<string, unknown>>
      answers: Array<{
        id: string
        attachments: Array<{
          id: string
          url: string
          altText: string | null
          mimeType: string
          sortOrder: number
        }>
      }>
    }
    expect(detail.attachments).toEqual([])
    const answerDetail = detail.answers.find(
      (item) => item.id === createdAnswer.id
    )
    expect(answerDetail?.attachments).toHaveLength(1)
    expect(answerDetail?.attachments[0]?.id).toBe(rows[0]!.id)
    expect(answerDetail?.attachments[0]?.altText).toBeNull()
    expect(answerDetail?.attachments[0]?.mimeType).toBe("image/webp")
    expect(answerDetail?.attachments[0]?.sortOrder).toBe(0)
    expect(
      new URL(
        answerDetail!.attachments[0]!.url,
        "http://localhost"
      ).searchParams.get("disposition")
    ).toBe("inline")
  })

  it("rejects foreign, tampered, expired, missing, mismatched, duplicate, and excessive Attachment submissions", async () => {
    const { app, storage } = await createIsolatedQaApp(
      "gibiverse-qa-attach-reject-"
    )
    const scope = createTestScope("qa_attach_reject")
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "QAR",
    })
    const student = await createAuthenticatedStudent({
      scope,
      label: "owner",
      name: "Owner Student",
    })
    const otherStudent = await createAuthenticatedStudent({
      scope,
      label: "other",
      name: "Other Student",
    })

    async function postQuestionWithAttachments(
      cookie: string,
      attachments: Array<{ uploadToken: string; altText?: string }>
    ) {
      return app.request("/api/questions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie,
        },
        body: JSON.stringify({
          courseId: academic.courseId,
          title: `Attachment rejection ${scope.suffix}`,
          body: "Testing invalid attachment submissions.",
          attachments,
        }),
      })
    }

    const foreignUpload = await uploadAttachmentFixture({
      app,
      cookie: student.cookie,
      fileName: "foreign.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })

    const foreignRes = await postQuestionWithAttachments(otherStudent.cookie, [
      { uploadToken: foreignUpload.intent.uploadToken },
    ])
    expect(foreignRes.status).toBe(403)
    expect(((await foreignRes.json()) as { error: string }).error).toMatch(
      /does not belong/i
    )

    const tamperedRes = await postQuestionWithAttachments(student.cookie, [
      { uploadToken: `${foreignUpload.intent.uploadToken}tampered` },
    ])
    expect(tamperedRes.status).toBe(400)
    expect(((await tamperedRes.json()) as { error: string }).error).toMatch(
      /signature/i
    )

    const missingHead = await createUploadIntent(app, student.cookie, {
      fileName: "missing.png",
      mimeType: "image/png",
      fileSize: PNG_DATA.byteLength,
    })
    const missingRes = await postQuestionWithAttachments(student.cookie, [
      { uploadToken: missingHead.uploadToken },
    ])
    expect(missingRes.status).toBe(400)
    expect(((await missingRes.json()) as { error: string }).error).toMatch(
      /not found in storage/i
    )

    const expiredIntent = await uploadAttachmentFixture({
      app,
      cookie: student.cookie,
      fileName: "expired.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })
    const expiredPendingKey = extractUploadKey(expiredIntent.intent.uploadUrl)
    const expiredToken = signUploadToken(
      {
        studentId: student.userId,
        pendingKey: expiredPendingKey,
        fileName: "expired.png",
        mimeType: "image/png",
        fileSize: PNG_DATA.byteLength,
        expiresAt: Math.floor(Date.now() / 1000) - 60,
      },
      TEST_SIGNING_SECRET
    )
    const expiredRes = await postQuestionWithAttachments(student.cookie, [
      { uploadToken: expiredToken },
    ])
    expect(expiredRes.status).toBe(400)
    expect(((await expiredRes.json()) as { error: string }).error).toMatch(
      /expired/i
    )

    const sizeIntent = await createUploadIntent(app, student.cookie, {
      fileName: "size.png",
      mimeType: "image/png",
      fileSize: PNG_DATA.byteLength,
    })
    const sizePendingKey = extractUploadKey(sizeIntent.uploadUrl)
    await storage.writeObject(sizePendingKey, Buffer.from("abc"), {
      contentType: "image/png",
    })
    const sizeRes = await postQuestionWithAttachments(student.cookie, [
      { uploadToken: sizeIntent.uploadToken },
    ])
    expect(sizeRes.status).toBe(400)
    expect(((await sizeRes.json()) as { error: string }).error).toMatch(/size/i)
    expect(await storage.head(sizePendingKey)).toBeNull()

    const mimeIntent = await createUploadIntent(app, student.cookie, {
      fileName: "mime.png",
      mimeType: "image/png",
      fileSize: PNG_DATA.byteLength,
    })
    const mimePendingKey = extractUploadKey(mimeIntent.uploadUrl)
    await storage.writeObject(mimePendingKey, PNG_DATA, {
      contentType: "image/jpeg",
    })
    const mimeRes = await postQuestionWithAttachments(student.cookie, [
      { uploadToken: mimeIntent.uploadToken },
    ])
    expect(mimeRes.status).toBe(400)
    expect(((await mimeRes.json()) as { error: string }).error).toMatch(
      /content type/i
    )
    expect(await storage.head(mimePendingKey)).toBeNull()

    const duplicateUpload = await uploadAttachmentFixture({
      app,
      cookie: student.cookie,
      fileName: "duplicate.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })
    const duplicateRes = await postQuestionWithAttachments(student.cookie, [
      { uploadToken: duplicateUpload.intent.uploadToken },
      { uploadToken: duplicateUpload.intent.uploadToken },
    ])
    expect(duplicateRes.status).toBe(400)
    expect(((await duplicateRes.json()) as { error: string }).error).toMatch(
      /duplicate/i
    )

    const excessiveRes = await postQuestionWithAttachments(
      student.cookie,
      Array.from({ length: MAX_ATTACHMENTS_PER_TARGET + 1 }, () => ({
        uploadToken: "token.signature",
      }))
    )
    expect(excessiveRes.status).toBe(400)
    expect(((await excessiveRes.json()) as { error: string }).error).toMatch(
      /at most 4/i
    )

    const longAltRes = await postQuestionWithAttachments(student.cookie, [
      {
        uploadToken: duplicateUpload.intent.uploadToken,
        altText: "a".repeat(301),
      },
    ])
    expect(longAltRes.status).toBe(400)

    const [remaining] = await db
      .select({ id: question.id })
      .from(question)
      .where(eq(question.title, `Attachment rejection ${scope.suffix}`))
    expect(remaining).toBeUndefined()
  })
})

describe("Q&A Attachment promotion rollback cleanup", () => {
  function createFailingStorage(delegate: LocalStorage) {
    const promotedDestinations: string[] = []
    let copyAttempts = 0
    const storage: StorageProvider = {
      getUploadUrl: (key, opts) => delegate.getUploadUrl(key, opts),
      head: (key) => delegate.head(key),
      getDownloadUrl: (key, opts) => delegate.getDownloadUrl(key, opts),
      readRange: (key, start, end) => delegate.readRange(key, start, end),
      delete: (key) => delegate.delete(key),
      copy: async (sourceKey, destinationKey, opts) => {
        copyAttempts += 1
        if (copyAttempts === 2) {
          throw new Error("Simulated storage copy failure")
        }
        promotedDestinations.push(destinationKey)
        await delegate.copy(sourceKey, destinationKey, opts)
      },
    }
    return {
      storage,
      promotedDestinations,
      getCopyAttempts: () => copyAttempts,
    }
  }

  async function seedPendingAttachments(params: {
    storage: LocalStorage
    studentId: string
    prefix: string
    count: number
  }) {
    const pending: Array<{
      pendingKey: string
      uploadToken: string
      data: Buffer
    }> = []
    for (let index = 0; index < params.count; index += 1) {
      const fileName = `${params.prefix}-${index}.png`
      const pendingKey = `pending/qa-attachments/${params.studentId}/${params.prefix}-${index}/${fileName}`
      const data = Buffer.from(`image-data-${params.prefix}-${index}`)
      await params.storage.writeObject(pendingKey, data, {
        contentType: "image/png",
      })
      const uploadToken = signUploadToken(
        {
          studentId: params.studentId,
          pendingKey,
          fileName,
          mimeType: "image/png",
          fileSize: data.byteLength,
          expiresAt: Math.floor(Date.now() / 1000) + 600,
        },
        TEST_SIGNING_SECRET
      )
      pending.push({ pendingKey, uploadToken, data })
    }
    return pending
  }

  it("deletes already-promoted objects when Question attachment promotion rolls back", async () => {
    const scope = createTestScope("qa_attach_rollback_q")
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "QBR",
    })
    const student = await seedStudent({ scope, label: "rollback" })
    const storageDir = await createTempStorageDir(
      "gibiverse-qa-rollback-question-"
    )
    const localStorage = new LocalStorage({
      basePath: storageDir,
      secret: TEST_SIGNING_SECRET,
    })
    const failing = createFailingStorage(localStorage)
    const qa = createQa({
      db,
      storage: failing.storage,
      signingSecret: TEST_SIGNING_SECRET,
    })
    const pending = await seedPendingAttachments({
      storage: localStorage,
      studentId: student.id,
      prefix: "question",
      count: 2,
    })
    const title = `Rollback Question ${scope.suffix}`

    await expect(
      qa.ask({
        student: { id: student.id, name: student.name },
        courseId: academic.courseId,
        title,
        body: "Attachment promotion should roll back.",
        attachments: pending.map((item) => ({ uploadToken: item.uploadToken })),
      })
    ).rejects.toThrow("Simulated storage copy failure")
    expect(failing.getCopyAttempts()).toBe(2)
    expect(failing.promotedDestinations).toHaveLength(1)
    const promotedKey = failing.promotedDestinations[0]!
    expect(promotedKey.startsWith("qa-attachments/question/")).toBe(true)
    expect(await localStorage.head(promotedKey)).toBeNull()

    const [questionRow] = await db
      .select({ id: question.id })
      .from(question)
      .where(eq(question.title, title))
    expect(questionRow).toBeUndefined()
  })

  it("deletes already-promoted objects when Answer attachment promotion rolls back", async () => {
    const scope = createTestScope("qa_attach_rollback_a")
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "QARB",
    })
    const author = await seedStudent({ scope, label: "author" })
    const responder = await seedStudent({ scope, label: "responder" })
    const seededQuestion = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.id,
    })
    const storageDir = await createTempStorageDir(
      "gibiverse-qa-rollback-answer-"
    )
    const localStorage = new LocalStorage({
      basePath: storageDir,
      secret: TEST_SIGNING_SECRET,
    })
    const failing = createFailingStorage(localStorage)
    const qa = createQa({
      db,
      storage: failing.storage,
      signingSecret: TEST_SIGNING_SECRET,
    })
    const pending = await seedPendingAttachments({
      storage: localStorage,
      studentId: responder.id,
      prefix: "answer",
      count: 2,
    })

    await expect(
      qa.answer({
        student: { id: responder.id, name: responder.name },
        questionId: seededQuestion.id,
        body: "Attachment promotion should roll back.",
        attachments: pending.map((item) => ({ uploadToken: item.uploadToken })),
      })
    ).rejects.toThrow("Simulated storage copy failure")
    expect(failing.getCopyAttempts()).toBe(2)
    expect(failing.promotedDestinations).toHaveLength(1)
    const promotedKey = failing.promotedDestinations[0]!
    expect(promotedKey.startsWith("qa-attachments/answer/")).toBe(true)
    expect(await localStorage.head(promotedKey)).toBeNull()

    const answerRows = await db
      .select({ id: answer.id })
      .from(answer)
      .where(eq(answer.questionId, seededQuestion.id))
    expect(answerRows).toHaveLength(0)
  })
})
