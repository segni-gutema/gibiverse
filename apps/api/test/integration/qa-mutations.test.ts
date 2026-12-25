import { eq } from "drizzle-orm"
import { describe, expect, it, onTestFinished, vi } from "vitest"
import { MAX_ATTACHMENTS_PER_TARGET } from "@gibiverse/shared/types"
import { createApp } from "../../src/app.js"
import db from "../../src/db/index.js"
import { qaAttachment } from "../../src/db/schema/qa-attachment.js"
import { answer, question } from "../../src/db/schema/question.js"
import { LocalStorage, type StorageProvider } from "../../src/storage/index.js"
import {
  createTempStorageDir,
  TEST_SIGNING_SECRET,
} from "./course-material-helpers.js"
import {
  createAuthenticatedStudent,
  createTestScope,
  seedAcademicHierarchy,
  seedCourse,
  type TestScope,
} from "./fixtures.js"
import { registerQuestionCleanup } from "./qa-helpers.js"

const PNG_DATA = Buffer.from("fake-png-image-bytes")
const JPEG_DATA = Buffer.from("fake-jpeg-image-bytes")

async function createIsolatedQaApp(
  prefix: string,
  options?: { storage?: StorageProvider }
) {
  const storageDir = await createTempStorageDir(prefix)
  const storage =
    options?.storage ??
    new LocalStorage({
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

async function uploadAttachmentFixture(params: {
  app: ReturnType<typeof createApp>
  cookie: string
  fileName: string
  mimeType: string
  data: Buffer
}) {
  const intentRes = await params.app.request(
    "/api/questions/attachments/upload-intent",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: params.cookie,
      },
      body: JSON.stringify({
        fileName: params.fileName,
        mimeType: params.mimeType,
        fileSize: params.data.byteLength,
      }),
    }
  )
  expect(intentRes.status).toBe(200)
  const intent = (await intentRes.json()) as {
    uploadUrl: string
    uploadToken: string
    expiresAt: string
  }
  const pendingKey = extractUploadKey(intent.uploadUrl)
  const putRes = await params.app.request(intent.uploadUrl, {
    method: "PUT",
    headers: {
      "content-type": params.mimeType,
      "content-length": String(params.data.byteLength),
    },
    body: new Uint8Array(params.data),
  })
  expect(putRes.status).toBe(200)
  return { intent, pendingKey }
}

type AttachmentSummaryJson = {
  id: string
  url: string
  expiresAt: string
  mimeType: string
  fileSize: number
  altText: string | null
  sortOrder: number
}

type AnswerDetailJson = {
  id: string
  body: string
  questionId: string
  studentId: string
  studentName: string
  isAccepted: boolean
  createdAt: string
  updatedAt: string
  editedAt: string | null
  attachments: AttachmentSummaryJson[]
}

type QuestionDetailJson = {
  id: string
  title: string
  body: string
  courseId: string
  universityId: string
  studentId: string
  studentName: string
  answerCount: number
  acceptedAnswerId: string | null
  createdAt: string
  updatedAt: string
  editedAt: string | null
  attachments: AttachmentSummaryJson[]
  answers: AnswerDetailJson[]
}

type MutationFixture = {
  scope: TestScope
  app: ReturnType<typeof createApp>
  storage: LocalStorage
  storageDir: string
  academic: Awaited<ReturnType<typeof seedAcademicHierarchy>>
  otherCourse: Awaited<ReturnType<typeof seedCourse>>
  author: Awaited<ReturnType<typeof createAuthenticatedStudent>>
  peer: Awaited<ReturnType<typeof createAuthenticatedStudent>>
}

async function createMutationFixture(prefix: string): Promise<MutationFixture> {
  const storageDir = await createTempStorageDir(`${prefix}-`)
  const storage = new LocalStorage({
    basePath: storageDir,
    secret: TEST_SIGNING_SECRET,
  })
  const app = createApp({ storage })
  const scope = createTestScope(prefix)
  const academic = await seedAcademicHierarchy({
    scope,
    courseCodeTag: "QMA",
  })
  const otherCourse = await seedCourse({
    scope,
    universityId: academic.universityId,
    departmentId: academic.departmentId,
    label: "other_course",
    name: "Other Question Course",
    codeTag: "OQC",
  })
  const author = await createAuthenticatedStudent({
    scope,
    label: "author",
    name: "Author Student",
  })
  const peer = await createAuthenticatedStudent({
    scope,
    label: "peer",
    name: "Peer Student",
  })
  return {
    scope,
    app,
    storage,
    storageDir,
    academic,
    otherCourse,
    author,
    peer,
  }
}

async function createQuestion(
  fx: MutationFixture,
  input?: {
    title?: string
    body?: string
    courseId?: string
    attachments?: Array<{ uploadToken: string; altText?: string }>
  }
): Promise<QuestionDetailJson> {
  const res = await fx.app.request("/api/questions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: fx.author.cookie,
    },
    body: JSON.stringify({
      courseId: input?.courseId ?? fx.academic.courseId,
      title: input?.title ?? `Question ${fx.scope.suffix}`,
      body: input?.body ?? "Original question body",
      ...(input?.attachments ? { attachments: input.attachments } : {}),
    }),
  })
  expect(res.status).toBe(201)
  const created = (await res.json()) as { id: string }
  registerQuestionCleanup(created.id)
  return getQuestion(fx, created.id)
}

async function getQuestion(
  fx: MutationFixture,
  questionId: string
): Promise<QuestionDetailJson> {
  const res = await fx.app.request(`/api/questions/${questionId}`)
  expect(res.status).toBe(200)
  return (await res.json()) as QuestionDetailJson
}

async function createAnswer(
  fx: MutationFixture,
  questionId: string,
  options?: {
    cookie?: string
    body?: string
    attachments?: Array<{ uploadToken: string; altText?: string }>
  }
): Promise<AnswerDetailJson> {
  const res = await fx.app.request(`/api/questions/${questionId}/answers`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: options?.cookie ?? fx.peer.cookie,
    },
    body: JSON.stringify({
      body: options?.body ?? "Original answer body",
      ...(options?.attachments ? { attachments: options.attachments } : {}),
    }),
  })
  expect(res.status).toBe(201)
  const created = (await res.json()) as { id: string }
  const detail = await getQuestion(fx, questionId)
  const answerDetail = detail.answers.find((item) => item.id === created.id)
  if (!answerDetail) {
    throw new Error("Created answer not found in question detail")
  }
  return answerDetail
}

async function patchQuestion(
  fx: MutationFixture,
  questionId: string,
  body: Record<string, unknown>,
  cookie?: string
) {
  return fx.app.request(`/api/questions/${questionId}`, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  })
}

async function patchAnswer(
  fx: MutationFixture,
  questionId: string,
  answerId: string,
  body: Record<string, unknown>,
  cookie?: string
) {
  return fx.app.request(`/api/questions/${questionId}/answers/${answerId}`, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  })
}

async function deleteQuestion(
  fx: MutationFixture,
  questionId: string,
  cookie?: string
) {
  return fx.app.request(`/api/questions/${questionId}`, {
    method: "DELETE",
    headers: cookie ? { cookie } : {},
  })
}

async function deleteAnswer(
  fx: MutationFixture,
  questionId: string,
  answerId: string,
  cookie?: string
) {
  return fx.app.request(`/api/questions/${questionId}/answers/${answerId}`, {
    method: "DELETE",
    headers: cookie ? { cookie } : {},
  })
}

async function acceptAnswer(
  fx: MutationFixture,
  questionId: string,
  answerId: string | null
) {
  return fx.app.request(`/api/questions/${questionId}/accept`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: fx.author.cookie,
    },
    body: JSON.stringify({ answerId }),
  })
}

class FailingCanonicalQaDeleteStorage extends LocalStorage {
  override async delete(key: string): Promise<void> {
    if (key.startsWith("qa-attachments/")) {
      throw new Error("Simulated Attachment storage delete failure")
    }
    return super.delete(key)
  }
}

describe("Question and Answer author-only PATCH and DELETE integration", () => {
  it("requires authentication for Question and Answer mutations", async () => {
    const fx = await createMutationFixture("qa_mut_unauth")
    const createdQuestion = await createQuestion(fx)
    const createdAnswer = await createAnswer(fx, createdQuestion.id)

    const questionPatch = await patchQuestion(fx, createdQuestion.id, {
      title: "Unauthorized",
    })
    expect(questionPatch.status).toBe(401)

    const questionDelete = await deleteQuestion(fx, createdQuestion.id)
    expect(questionDelete.status).toBe(401)

    const answerPatch = await patchAnswer(
      fx,
      createdQuestion.id,
      createdAnswer.id,
      { body: "Unauthorized" }
    )
    expect(answerPatch.status).toBe(401)

    const answerDelete = await deleteAnswer(
      fx,
      createdQuestion.id,
      createdAnswer.id
    )
    expect(answerDelete.status).toBe(401)

    const detail = await getQuestion(fx, createdQuestion.id)
    expect(detail.title).toBe(createdQuestion.title)
    expect(detail.answers[0]?.body).toBe(createdAnswer.body)
  })

  it("returns 404 for missing Questions and Answers", async () => {
    const fx = await createMutationFixture("qa_mut_missing")
    const createdQuestion = await createQuestion(fx)

    const missingQuestionPatch = await patchQuestion(
      fx,
      "missing-question",
      { title: "Missing" },
      fx.author.cookie
    )
    expect(missingQuestionPatch.status).toBe(404)

    const missingQuestionDelete = await deleteQuestion(
      fx,
      "missing-question",
      fx.author.cookie
    )
    expect(missingQuestionDelete.status).toBe(404)

    const missingAnswerPatch = await patchAnswer(
      fx,
      createdQuestion.id,
      "missing-answer",
      { body: "Missing" },
      fx.author.cookie
    )
    expect(missingAnswerPatch.status).toBe(404)

    const missingAnswerDelete = await deleteAnswer(
      fx,
      createdQuestion.id,
      "missing-answer",
      fx.author.cookie
    )
    expect(missingAnswerDelete.status).toBe(404)
  })

  it("forbids non-authors from editing and deleting Questions and Answers with 403", async () => {
    const fx = await createMutationFixture("qa_mut_forbidden")
    const upload = await uploadAttachmentFixture({
      app: fx.app,
      cookie: fx.author.cookie,
      fileName: "question.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })
    const createdQuestion = await createQuestion(fx, {
      attachments: [{ uploadToken: upload.intent.uploadToken }],
    })
    const createdAnswer = await createAnswer(fx, createdQuestion.id, {
      cookie: fx.peer.cookie,
    })

    const peerPatchQuestion = await patchQuestion(
      fx,
      createdQuestion.id,
      { title: "Stolen title" },
      fx.peer.cookie
    )
    expect(peerPatchQuestion.status).toBe(403)

    const peerDeleteQuestion = await deleteQuestion(
      fx,
      createdQuestion.id,
      fx.peer.cookie
    )
    expect(peerDeleteQuestion.status).toBe(403)

    const questionAuthorPatchAnswer = await patchAnswer(
      fx,
      createdQuestion.id,
      createdAnswer.id,
      { body: "Stolen answer" },
      fx.author.cookie
    )
    expect(questionAuthorPatchAnswer.status).toBe(403)

    const questionAuthorDeleteAnswer = await deleteAnswer(
      fx,
      createdQuestion.id,
      createdAnswer.id,
      fx.author.cookie
    )
    expect(questionAuthorDeleteAnswer.status).toBe(403)

    const detail = await getQuestion(fx, createdQuestion.id)
    expect(detail.title).toBe(createdQuestion.title)
    expect(detail.editedAt).toBeNull()
    expect(detail.attachments).toHaveLength(1)
    expect(detail.answers[0]?.body).toBe(createdAnswer.body)
    expect(detail.answers[0]?.editedAt).toBeNull()

    const [questionAttachment] = await db
      .select({ filePath: qaAttachment.filePath })
      .from(qaAttachment)
      .where(eq(qaAttachment.questionId, createdQuestion.id))
    expect(questionAttachment).toBeDefined()
    expect(await fx.storage.head(questionAttachment!.filePath)).not.toBeNull()
  })

  it("validates partial PATCH payloads and keeps Question edits atomic on Attachment failures", async () => {
    const fx = await createMutationFixture("qa_mut_validation")
    const firstUpload = await uploadAttachmentFixture({
      app: fx.app,
      cookie: fx.author.cookie,
      fileName: "first.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })
    const createdQuestion = await createQuestion(fx, {
      attachments: [{ uploadToken: firstUpload.intent.uploadToken }],
    })
    const existingAttachment = createdQuestion.attachments[0]!

    const emptyRes = await patchQuestion(
      fx,
      createdQuestion.id,
      {},
      fx.author.cookie
    )
    expect(emptyRes.status).toBe(400)
    expect(await emptyRes.json()).toMatchObject({
      error: "At least one editable field is required",
    })

    const client = await fx.app.request(
      `/api/questions/${createdQuestion.id}`,
      {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          cookie: fx.author.cookie,
        },
        body: JSON.stringify({ title: "   " }),
      }
    )
    expect(client.status).toBe(400)

    const blankTitle = await patchQuestion(
      fx,
      createdQuestion.id,
      { title: "   " },
      fx.author.cookie
    )
    expect(blankTitle.status).toBe(400)

    const unknownCourse = await patchQuestion(
      fx,
      createdQuestion.id,
      { courseId: "missing-course" },
      fx.author.cookie
    )
    expect(unknownCourse.status).toBe(400)

    const atomicFailure = await patchQuestion(
      fx,
      createdQuestion.id,
      {
        title: "Should not persist",
        removeAttachmentIds: ["missing-attachment"],
      },
      fx.author.cookie
    )
    expect(atomicFailure.status).toBe(400)
    expect((await atomicFailure.json()) as { error: string }).toMatchObject({
      error: "Attachment not found on this question",
    })

    const mixedRemoveAndUpdate = await patchQuestion(
      fx,
      createdQuestion.id,
      {
        removeAttachmentIds: [existingAttachment.id],
        updatedAttachments: [{ id: existingAttachment.id, altText: "Nope" }],
      },
      fx.author.cookie
    )
    expect(mixedRemoveAndUpdate.status).toBe(400)

    const unchanged = await getQuestion(fx, createdQuestion.id)
    expect(unchanged.title).toBe(createdQuestion.title)
    expect(unchanged.editedAt).toBeNull()
    expect(unchanged.attachments).toHaveLength(1)
    expect(unchanged.attachments[0]?.id).toBe(existingAttachment.id)
  })

  it("enforces the total Attachment limit on Question edits", async () => {
    const fx = await createMutationFixture("qa_mut_limit")
    const existingUploads = await Promise.all(
      Array.from({ length: 2 }, async (_, index) =>
        uploadAttachmentFixture({
          app: fx.app,
          cookie: fx.author.cookie,
          fileName: `existing-${index}.png`,
          mimeType: "image/png",
          data: PNG_DATA,
        })
      )
    )
    const createdQuestion = await createQuestion(fx, {
      attachments: existingUploads.map((upload) => ({
        uploadToken: upload.intent.uploadToken,
      })),
    })
    const newUploads = await Promise.all(
      Array.from({ length: MAX_ATTACHMENTS_PER_TARGET - 1 }, async (_, index) =>
        uploadAttachmentFixture({
          app: fx.app,
          cookie: fx.author.cookie,
          fileName: `new-${index}.png`,
          mimeType: "image/png",
          data: PNG_DATA,
        })
      )
    )

    const overLimit = await patchQuestion(
      fx,
      createdQuestion.id,
      {
        title: "Should not save",
        newAttachments: newUploads.map((upload) => ({
          uploadToken: upload.intent.uploadToken,
        })),
      },
      fx.author.cookie
    )
    expect(overLimit.status).toBe(400)
    expect((await overLimit.json()) as { error: string }).toMatchObject({
      error: `At most ${MAX_ATTACHMENTS_PER_TARGET} Attachments are allowed`,
    })

    const unchanged = await getQuestion(fx, createdQuestion.id)
    expect(unchanged.title).toBe(createdQuestion.title)
    expect(unchanged.editedAt).toBeNull()
    expect(unchanged.attachments).toHaveLength(2)
  })

  it("updates Question fields, sets editedAt only on genuine changes, and ignores no-op saves", async () => {
    const fx = await createMutationFixture("qa_mut_question_update")

    const created = await createQuestion(fx, {
      title: "Initial title",
      body: "Initial body",
    })

    const noopRes = await patchQuestion(
      fx,
      created.id,
      {
        title: "  Initial title  ",
        body: "  Initial body  ",
        courseId: ` ${fx.academic.courseId} `,
      },
      fx.author.cookie
    )
    expect(noopRes.status).toBe(200)
    const noopBody = (await noopRes.json()) as QuestionDetailJson
    expect(noopBody.editedAt).toBeNull()
    expect(noopBody.updatedAt).toBe(created.updatedAt)

    const updateRes = await patchQuestion(
      fx,
      created.id,
      {
        title: "  Updated title  ",
        body: "  Updated body  ",
        courseId: fx.otherCourse.id,
      },
      fx.author.cookie
    )
    expect(updateRes.status).toBe(200)
    const updated = (await updateRes.json()) as QuestionDetailJson
    expect(updated.title).toBe("Updated title")
    expect(updated.body).toBe("Updated body")
    expect(updated.courseId).toBe(fx.otherCourse.id)
    expect(updated.universityId).toBe(fx.academic.universityId)
    expect(updated.editedAt).toBeTruthy()

    const [row] = await db
      .select({
        editedAt: question.editedAt,
        updatedAt: question.updatedAt,
      })
      .from(question)
      .where(eq(question.id, created.id))
    expect(row?.editedAt).toBeInstanceOf(Date)

    const repeatedRes = await patchQuestion(
      fx,
      created.id,
      { title: "Updated title" },
      fx.author.cookie
    )
    expect(repeatedRes.status).toBe(200)
    const repeated = (await repeatedRes.json()) as QuestionDetailJson
    expect(repeated.editedAt).toBe(updated.editedAt)

    const [afterRepeat] = await db
      .select({
        editedAt: question.editedAt,
        updatedAt: question.updatedAt,
      })
      .from(question)
      .where(eq(question.id, created.id))
    expect(afterRepeat?.editedAt?.getTime()).toBe(row?.editedAt?.getTime())
    expect(afterRepeat?.updatedAt?.getTime()).toBe(row?.updatedAt?.getTime())
  })

  it("applies Question Attachment adds, removals, and alt-text updates atomically and cleans removed storage", async () => {
    const fx = await createMutationFixture("qa_mut_question_attachments")
    const keepUpload = await uploadAttachmentFixture({
      app: fx.app,
      cookie: fx.author.cookie,
      fileName: "keep.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })
    const removeUpload = await uploadAttachmentFixture({
      app: fx.app,
      cookie: fx.author.cookie,
      fileName: "remove.jpg",
      mimeType: "image/jpeg",
      data: JPEG_DATA,
    })
    const created = await createQuestion(fx, {
      attachments: [
        {
          uploadToken: keepUpload.intent.uploadToken,
          altText: "Original alt",
        },
        { uploadToken: removeUpload.intent.uploadToken },
      ],
    })
    const keepAttachment = created.attachments.find(
      (attachment) => attachment.altText === "Original alt"
    )!
    const removeAttachment = created.attachments.find(
      (attachment) => attachment.id !== keepAttachment.id
    )!

    const [keepRow] = await db
      .select({ filePath: qaAttachment.filePath })
      .from(qaAttachment)
      .where(eq(qaAttachment.id, keepAttachment.id))
    const [removeRow] = await db
      .select({ filePath: qaAttachment.filePath })
      .from(qaAttachment)
      .where(eq(qaAttachment.id, removeAttachment.id))
    expect(keepRow).toBeDefined()
    expect(removeRow).toBeDefined()
    expect(await fx.storage.head(removeRow!.filePath)).not.toBeNull()

    const newUpload = await uploadAttachmentFixture({
      app: fx.app,
      cookie: fx.author.cookie,
      fileName: "added.webp",
      mimeType: "image/webp",
      data: Buffer.from("fake-webp-image-bytes"),
    })

    // A no-op alt-text update must not mark the Question as edited.
    const noopAltRes = await patchQuestion(
      fx,
      created.id,
      {
        updatedAttachments: [
          { id: keepAttachment.id, altText: "  Original alt  " },
        ],
      },
      fx.author.cookie
    )
    expect(noopAltRes.status).toBe(200)
    const noopAltBody = (await noopAltRes.json()) as QuestionDetailJson
    expect(noopAltBody.editedAt).toBeNull()

    const editRes = await patchQuestion(
      fx,
      created.id,
      {
        updatedAttachments: [
          { id: keepAttachment.id, altText: "  Updated alt  " },
        ],
        removeAttachmentIds: [removeAttachment.id],
        newAttachments: [{ uploadToken: newUpload.intent.uploadToken }],
      },
      fx.author.cookie
    )
    expect(editRes.status).toBe(200)
    const edited = (await editRes.json()) as QuestionDetailJson
    expect(edited.editedAt).toBeTruthy()
    expect(edited.title).toBe(created.title)
    expect(edited.attachments).toHaveLength(2)
    const updatedKeep = edited.attachments.find(
      (attachment) => attachment.id === keepAttachment.id
    )
    expect(updatedKeep?.altText).toBe("Updated alt")
    const addedAttachment = edited.attachments.find(
      (attachment) => attachment.id !== keepAttachment.id
    )
    expect(addedAttachment).toBeDefined()
    expect(addedAttachment?.mimeType).toBe("image/webp")
    expect(addedAttachment?.sortOrder).toBe(2)

    const [removedRow] = await db
      .select({ id: qaAttachment.id })
      .from(qaAttachment)
      .where(eq(qaAttachment.id, removeAttachment.id))
    expect(removedRow).toBeUndefined()
    expect(await fx.storage.head(removeRow!.filePath)).toBeNull()
    expect(await fx.storage.head(newUpload.pendingKey)).toBeNull()
    expect(await fx.storage.head(keepRow!.filePath)).not.toBeNull()

    const [addedRow] = await db
      .select({ filePath: qaAttachment.filePath })
      .from(qaAttachment)
      .where(eq(qaAttachment.id, addedAttachment!.id))
    expect(addedRow).toBeDefined()
    expect(await fx.storage.head(addedRow!.filePath)).not.toBeNull()
  })

  it("returns 409 when deleting a Question that has Answers and keeps data intact", async () => {
    const fx = await createMutationFixture("qa_mut_question_409")
    const upload = await uploadAttachmentFixture({
      app: fx.app,
      cookie: fx.author.cookie,
      fileName: "conflict.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })
    const created = await createQuestion(fx, {
      attachments: [{ uploadToken: upload.intent.uploadToken }],
    })
    await createAnswer(fx, created.id)

    const deleteRes = await deleteQuestion(fx, created.id, fx.author.cookie)
    expect(deleteRes.status).toBe(409)
    expect((await deleteRes.json()) as { error: string }).toEqual({
      error: "Cannot delete a question that has answers",
    })

    const detail = await getQuestion(fx, created.id)
    expect(detail.attachments).toHaveLength(1)
    expect(detail.answers).toHaveLength(1)

    const [row] = await db
      .select({ id: question.id })
      .from(question)
      .where(eq(question.id, created.id))
    expect(row).toBeDefined()
    const [attachmentRow] = await db
      .select({ filePath: qaAttachment.filePath })
      .from(qaAttachment)
      .where(eq(qaAttachment.questionId, created.id))
    expect(await fx.storage.head(attachmentRow!.filePath)).not.toBeNull()
  })

  it("waits on the parent Question row lock before returning 409 for concurrent Answer creation", async () => {
    const fx = await createMutationFixture("qa_mut_question_lock")
    const created = await createQuestion(fx, { title: "Lock target" })

    let releaseLock!: () => void
    const releasePromise = new Promise<void>((resolve) => {
      releaseLock = resolve
    })
    let lockAcquired!: () => void
    const lockAcquiredPromise = new Promise<void>((resolve) => {
      lockAcquired = resolve
    })

    const lockingTx = db.transaction(async (tx) => {
      await tx
        .select({ id: question.id })
        .from(question)
        .where(eq(question.id, created.id))
        .for("update")
      lockAcquired()
      await releasePromise
      await tx.insert(answer).values({
        id: `${created.id}_concurrent_answer`,
        body: "Concurrent answer",
        questionId: created.id,
        userId: fx.peer.userId,
      })
      await tx
        .update(question)
        .set({ answerCount: 1 })
        .where(eq(question.id, created.id))
    })
    onTestFinished(async () => {
      releaseLock()
      await lockingTx.catch(() => undefined)
      await db
        .delete(answer)
        .where(eq(answer.id, `${created.id}_concurrent_answer`))
    })

    await lockAcquiredPromise
    const deletePromise = deleteQuestion(fx, created.id, fx.author.cookie)
    releaseLock()
    await lockingTx
    const deleteRes = await deletePromise

    expect(deleteRes.status).toBe(409)
    const detail = await getQuestion(fx, created.id)
    expect(detail.answerCount).toBe(1)
  })

  it("hard-deletes an unanswered Question, cascades Attachment keys, and deletes storage objects", async () => {
    const fx = await createMutationFixture("qa_mut_question_delete")
    const upload = await uploadAttachmentFixture({
      app: fx.app,
      cookie: fx.author.cookie,
      fileName: "delete-me.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })
    const created = await createQuestion(fx, {
      attachments: [{ uploadToken: upload.intent.uploadToken }],
    })
    const [attachmentRow] = await db
      .select({
        id: qaAttachment.id,
        filePath: qaAttachment.filePath,
      })
      .from(qaAttachment)
      .where(eq(qaAttachment.questionId, created.id))
    expect(attachmentRow).toBeDefined()
    expect(await fx.storage.head(attachmentRow!.filePath)).not.toBeNull()

    const deleteRes = await deleteQuestion(fx, created.id, fx.author.cookie)
    expect(deleteRes.status).toBe(204)
    expect(await deleteRes.text()).toBe("")

    const detailRes = await fx.app.request(`/api/questions/${created.id}`)
    expect(detailRes.status).toBe(404)
    const [questionRow] = await db
      .select({ id: question.id })
      .from(question)
      .where(eq(question.id, created.id))
    expect(questionRow).toBeUndefined()
    const [remainingAttachment] = await db
      .select({ id: qaAttachment.id })
      .from(qaAttachment)
      .where(eq(qaAttachment.id, attachmentRow!.id))
    expect(remainingAttachment).toBeUndefined()
    expect(await fx.storage.head(attachmentRow!.filePath)).toBeNull()

    const repeatDelete = await deleteQuestion(fx, created.id, fx.author.cookie)
    expect(repeatDelete.status).toBe(404)
  })

  it("preserves Accepted Answer status when the answer author edits, ignores no-op saves, and validates wrong Question IDs", async () => {
    const fx = await createMutationFixture("qa_mut_answer_update")
    const createdQuestion = await createQuestion(fx)
    const createdAnswer = await createAnswer(fx, createdQuestion.id, {
      body: "Original answer body",
    })

    const wrongQuestionEdit = await patchAnswer(
      fx,
      "wrong-question-id",
      createdAnswer.id,
      { body: "Should not find answer" },
      fx.peer.cookie
    )
    expect(wrongQuestionEdit.status).toBe(404)

    const acceptRes = await acceptAnswer(
      fx,
      createdQuestion.id,
      createdAnswer.id
    )
    expect(acceptRes.status).toBe(200)

    const noopRes = await patchAnswer(
      fx,
      createdQuestion.id,
      createdAnswer.id,
      { body: "  Original answer body  " },
      fx.peer.cookie
    )
    expect(noopRes.status).toBe(200)
    const noopBody = (await noopRes.json()) as AnswerDetailJson
    expect(noopBody.editedAt).toBeNull()
    expect(noopBody.updatedAt).toBe(createdAnswer.updatedAt)
    expect(noopBody.isAccepted).toBe(true)

    const updateRes = await patchAnswer(
      fx,
      createdQuestion.id,
      createdAnswer.id,
      { body: "  Updated answer body  " },
      fx.peer.cookie
    )
    expect(updateRes.status).toBe(200)
    const updated = (await updateRes.json()) as AnswerDetailJson
    expect(updated.body).toBe("Updated answer body")
    expect(updated.editedAt).toBeTruthy()
    expect(updated.isAccepted).toBe(true)
    expect(updated.studentId).toBe(fx.peer.userId)

    const detail = await getQuestion(fx, createdQuestion.id)
    expect(detail.acceptedAnswerId).toBe(createdAnswer.id)
    expect(detail.answers[0]?.isAccepted).toBe(true)
    expect(detail.answers[0]?.body).toBe("Updated answer body")
  })

  it("applies Answer Attachment adds, removals, and alt-text updates atomically with the total limit", async () => {
    const fx = await createMutationFixture("qa_mut_answer_attachments")
    const createdQuestion = await createQuestion(fx)
    const keepUpload = await uploadAttachmentFixture({
      app: fx.app,
      cookie: fx.peer.cookie,
      fileName: "answer-keep.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })
    const removeUpload = await uploadAttachmentFixture({
      app: fx.app,
      cookie: fx.peer.cookie,
      fileName: "answer-remove.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })
    const createdAnswer = await createAnswer(fx, createdQuestion.id, {
      attachments: [
        { uploadToken: keepUpload.intent.uploadToken, altText: "Keep alt" },
        { uploadToken: removeUpload.intent.uploadToken },
      ],
    })

    const keepAttachment = createdAnswer.attachments.find(
      (attachment) => attachment.altText === "Keep alt"
    )!
    const removeAttachment = createdAnswer.attachments.find(
      (attachment) => attachment.id !== keepAttachment.id
    )!
    const [removeRow] = await db
      .select({ filePath: qaAttachment.filePath })
      .from(qaAttachment)
      .where(eq(qaAttachment.id, removeAttachment.id))
    expect(removeRow).toBeDefined()

    const newUpload = await uploadAttachmentFixture({
      app: fx.app,
      cookie: fx.peer.cookie,
      fileName: "answer-new.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })

    const editRes = await patchAnswer(
      fx,
      createdQuestion.id,
      createdAnswer.id,
      {
        updatedAttachments: [
          { id: keepAttachment.id, altText: "Updated answer alt" },
        ],
        removeAttachmentIds: [removeAttachment.id],
        newAttachments: [{ uploadToken: newUpload.intent.uploadToken }],
      },
      fx.peer.cookie
    )
    expect(editRes.status).toBe(200)
    const edited = (await editRes.json()) as AnswerDetailJson
    expect(edited.editedAt).toBeTruthy()
    expect(edited.body).toBe(createdAnswer.body)
    expect(edited.attachments).toHaveLength(2)
    expect(
      edited.attachments.find(
        (attachment) => attachment.id === keepAttachment.id
      )?.altText
    ).toBe("Updated answer alt")
    const addedAttachment = edited.attachments.find(
      (attachment) => attachment.id !== keepAttachment.id
    )
    expect(addedAttachment?.sortOrder).toBe(2)
    expect(await fx.storage.head(removeRow!.filePath)).toBeNull()
    expect(await fx.storage.head(newUpload.pendingKey)).toBeNull()

    const [removedRow] = await db
      .select({ id: qaAttachment.id })
      .from(qaAttachment)
      .where(eq(qaAttachment.id, removeAttachment.id))
    expect(removedRow).toBeUndefined()

    const extraUploads = await Promise.all(
      Array.from({ length: 3 }, async (_, index) =>
        uploadAttachmentFixture({
          app: fx.app,
          cookie: fx.peer.cookie,
          fileName: `answer-extra-${index}.png`,
          mimeType: "image/png",
          data: PNG_DATA,
        })
      )
    )
    const overLimit = await patchAnswer(
      fx,
      createdQuestion.id,
      createdAnswer.id,
      {
        body: "Should not persist",
        newAttachments: extraUploads.map((upload) => ({
          uploadToken: upload.intent.uploadToken,
        })),
      },
      fx.peer.cookie
    )
    expect(overLimit.status).toBe(400)
    expect((await overLimit.json()) as { error: string }).toMatchObject({
      error: `At most ${MAX_ATTACHMENTS_PER_TARGET} Attachments are allowed`,
    })

    const detail = await getQuestion(fx, createdQuestion.id)
    expect(detail.answers[0]?.body).toBe(createdAnswer.body)
    expect(detail.answers[0]?.attachments).toHaveLength(2)
  })

  it("clears Accepted Answer status, decrements answerCount, and deletes Answer Attachments on answer delete", async () => {
    const fx = await createMutationFixture("qa_mut_answer_delete")
    const createdQuestion = await createQuestion(fx)
    const upload = await uploadAttachmentFixture({
      app: fx.app,
      cookie: fx.peer.cookie,
      fileName: "answer-delete.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })
    const acceptedAnswer = await createAnswer(fx, createdQuestion.id, {
      attachments: [{ uploadToken: upload.intent.uploadToken }],
    })
    const otherAnswer = await createAnswer(fx, createdQuestion.id, {
      cookie: fx.author.cookie,
      body: "Other answer",
    })

    const acceptRes = await acceptAnswer(
      fx,
      createdQuestion.id,
      acceptedAnswer.id
    )
    expect(acceptRes.status).toBe(200)
    expect((await getQuestion(fx, createdQuestion.id)).answerCount).toBe(2)

    const [attachmentRow] = await db
      .select({ id: qaAttachment.id, filePath: qaAttachment.filePath })
      .from(qaAttachment)
      .where(eq(qaAttachment.answerId, acceptedAnswer.id))
    expect(await fx.storage.head(attachmentRow!.filePath)).not.toBeNull()

    const wrongQuestionDelete = await deleteAnswer(
      fx,
      "other-question-id",
      acceptedAnswer.id,
      fx.peer.cookie
    )
    expect(wrongQuestionDelete.status).toBe(404)

    const deleteRes = await deleteAnswer(
      fx,
      createdQuestion.id,
      acceptedAnswer.id,
      fx.peer.cookie
    )
    expect(deleteRes.status).toBe(204)
    expect(await deleteRes.text()).toBe("")

    const [deletedAnswerRow] = await db
      .select({ id: answer.id })
      .from(answer)
      .where(eq(answer.id, acceptedAnswer.id))
    expect(deletedAnswerRow).toBeUndefined()
    const [attachmentAfterDelete] = await db
      .select({ id: qaAttachment.id })
      .from(qaAttachment)
      .where(eq(qaAttachment.id, attachmentRow!.id))
    expect(attachmentAfterDelete).toBeUndefined()
    expect(await fx.storage.head(attachmentRow!.filePath)).toBeNull()

    const detail = await getQuestion(fx, createdQuestion.id)
    expect(detail.acceptedAnswerId).toBeNull()
    expect(detail.answerCount).toBe(1)
    expect(detail.answers).toHaveLength(1)
    expect(detail.answers[0]?.id).toBe(otherAnswer.id)
    expect(detail.answers[0]?.isAccepted).toBe(false)

    const [questionRow] = await db
      .select({
        acceptedAnswerId: question.acceptedAnswerId,
        answerCount: question.answerCount,
      })
      .from(question)
      .where(eq(question.id, createdQuestion.id))
    expect(questionRow).toMatchObject({
      acceptedAnswerId: null,
      answerCount: 1,
    })

    const deleteLastRes = await deleteAnswer(
      fx,
      createdQuestion.id,
      otherAnswer.id,
      fx.author.cookie
    )
    expect(deleteLastRes.status).toBe(204)
    const afterLast = await getQuestion(fx, createdQuestion.id)
    expect(afterLast.answerCount).toBe(0)
    expect(afterLast.answers).toHaveLength(0)
  })

  it("leaves editedAt untouched when accepting or unaccepting an Answer", async () => {
    const fx = await createMutationFixture("qa_mut_accept_edited_at")
    const createdQuestion = await createQuestion(fx)
    const createdAnswer = await createAnswer(fx, createdQuestion.id)

    const editQuestionRes = await patchQuestion(
      fx,
      createdQuestion.id,
      { title: "Edited before accept" },
      fx.author.cookie
    )
    expect(editQuestionRes.status).toBe(200)
    const editedQuestion = (await editQuestionRes.json()) as QuestionDetailJson
    expect(editedQuestion.editedAt).toBeTruthy()

    const editAnswerRes = await patchAnswer(
      fx,
      createdQuestion.id,
      createdAnswer.id,
      { body: "Edited answer before accept" },
      fx.peer.cookie
    )
    expect(editAnswerRes.status).toBe(200)
    const editedAnswer = (await editAnswerRes.json()) as AnswerDetailJson
    expect(editedAnswer.editedAt).toBeTruthy()

    const acceptRes = await acceptAnswer(
      fx,
      createdQuestion.id,
      createdAnswer.id
    )
    expect(acceptRes.status).toBe(200)
    const acceptedDetail = await getQuestion(fx, createdQuestion.id)
    expect(acceptedDetail.editedAt).toBe(editedQuestion.editedAt)
    expect(acceptedDetail.answers[0]?.editedAt).toBe(editedAnswer.editedAt)

    const unacceptRes = await acceptAnswer(fx, createdQuestion.id, null)
    expect(unacceptRes.status).toBe(200)
    const unacceptedDetail = await getQuestion(fx, createdQuestion.id)
    expect(unacceptedDetail.editedAt).toBe(editedQuestion.editedAt)
    expect(unacceptedDetail.answers[0]?.editedAt).toBe(editedAnswer.editedAt)
  })

  it("still succeeds and logs structured errors when post-commit Attachment deletion fails", async () => {
    const storageDir = await createTempStorageDir(
      "gibiverse-qa-delete-failure-"
    )
    const failingStorage = new FailingCanonicalQaDeleteStorage({
      basePath: storageDir,
      secret: TEST_SIGNING_SECRET,
    })
    const { app } = await createIsolatedQaApp("gibiverse-qa-delete-failure-", {
      storage: failingStorage,
    })
    const scope = createTestScope("qa_mut_delete_failure")
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "QDF",
    })
    const author = await createAuthenticatedStudent({ scope, label: "author" })
    const responder = await createAuthenticatedStudent({
      scope,
      label: "responder",
    })

    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined)
    onTestFinished(() => {
      errorSpy.mockRestore()
    })

    const questionUpload = await uploadAttachmentFixture({
      app,
      cookie: author.cookie,
      fileName: "question-fail.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })
    const createQuestionRes = await app.request("/api/questions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: author.cookie,
      },
      body: JSON.stringify({
        courseId: academic.courseId,
        title: "Storage failure Question",
        body: "Testing post-commit storage failures.",
        attachments: [{ uploadToken: questionUpload.intent.uploadToken }],
      }),
    })
    expect(createQuestionRes.status).toBe(201)
    const questionCreated = (await createQuestionRes.json()) as { id: string }
    registerQuestionCleanup(questionCreated.id)

    const detailRes = await app.request(`/api/questions/${questionCreated.id}`)
    const detail = (await detailRes.json()) as QuestionDetailJson
    const questionAttachment = detail.attachments[0]!
    const [questionAttachmentRow] = await db
      .select({ filePath: qaAttachment.filePath })
      .from(qaAttachment)
      .where(eq(qaAttachment.id, questionAttachment.id))

    const patchQuestionRes = await app.request(
      `/api/questions/${questionCreated.id}`,
      {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          cookie: author.cookie,
        },
        body: JSON.stringify({
          removeAttachmentIds: [questionAttachment.id],
        }),
      }
    )
    expect(patchQuestionRes.status).toBe(200)
    expect(errorSpy).toHaveBeenCalledWith(
      "Failed to delete removed Attachment object from storage:",
      expect.objectContaining({
        entityType: "question",
        entityId: questionCreated.id,
        storageKey: questionAttachmentRow!.filePath,
      })
    )

    const answerUpload = await uploadAttachmentFixture({
      app,
      cookie: responder.cookie,
      fileName: "answer-fail.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })
    const createAnswerRes = await app.request(
      `/api/questions/${questionCreated.id}/answers`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: responder.cookie,
        },
        body: JSON.stringify({
          body: "Answer with Attachment",
          attachments: [{ uploadToken: answerUpload.intent.uploadToken }],
        }),
      }
    )
    expect(createAnswerRes.status).toBe(201)
    const createdAnswer = (await createAnswerRes.json()) as { id: string }
    const answerDetail = (await (
      await app.request(`/api/questions/${questionCreated.id}`)
    ).json()) as QuestionDetailJson
    const answerAttachment = answerDetail.answers[0]!.attachments[0]!
    const [answerAttachmentRow] = await db
      .select({ filePath: qaAttachment.filePath })
      .from(qaAttachment)
      .where(eq(qaAttachment.id, answerAttachment.id))

    errorSpy.mockClear()
    const deleteAnswerRes = await app.request(
      `/api/questions/${questionCreated.id}/answers/${createdAnswer.id}`,
      {
        method: "DELETE",
        headers: { cookie: responder.cookie },
      }
    )
    expect(deleteAnswerRes.status).toBe(204)
    expect(errorSpy).toHaveBeenCalledWith(
      "Failed to delete removed Attachment object from storage:",
      expect.objectContaining({
        entityType: "answer",
        entityId: createdAnswer.id,
        questionId: questionCreated.id,
        storageKey: answerAttachmentRow!.filePath,
      })
    )

    const secondUpload = await uploadAttachmentFixture({
      app,
      cookie: author.cookie,
      fileName: "question-delete-fail.png",
      mimeType: "image/png",
      data: PNG_DATA,
    })
    const secondCreateRes = await app.request("/api/questions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: author.cookie,
      },
      body: JSON.stringify({
        courseId: academic.courseId,
        title: "Storage failure deletion Question",
        body: "Testing post-commit storage failures.",
        attachments: [{ uploadToken: secondUpload.intent.uploadToken }],
      }),
    })
    expect(secondCreateRes.status).toBe(201)
    const secondQuestion = (await secondCreateRes.json()) as { id: string }
    registerQuestionCleanup(secondQuestion.id)
    const secondDetail = (await (
      await app.request(`/api/questions/${secondQuestion.id}`)
    ).json()) as QuestionDetailJson
    const secondAttachment = secondDetail.attachments[0]!
    const [secondAttachmentRow] = await db
      .select({ filePath: qaAttachment.filePath })
      .from(qaAttachment)
      .where(eq(qaAttachment.id, secondAttachment.id))

    errorSpy.mockClear()
    const deleteQuestionRes = await app.request(
      `/api/questions/${secondQuestion.id}`,
      {
        method: "DELETE",
        headers: { cookie: author.cookie },
      }
    )
    expect(deleteQuestionRes.status).toBe(204)
    expect(errorSpy).toHaveBeenCalledWith(
      "Failed to delete removed Attachment object from storage:",
      expect.objectContaining({
        entityType: "question",
        entityId: secondQuestion.id,
        storageKey: secondAttachmentRow!.filePath,
      })
    )
    const [questionRow] = await db
      .select({ id: question.id })
      .from(question)
      .where(eq(question.id, secondQuestion.id))
    expect(questionRow).toBeUndefined()
  })
})
