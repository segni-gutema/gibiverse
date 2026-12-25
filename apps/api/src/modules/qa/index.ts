import { randomUUID } from "node:crypto"
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  lt,
  or,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  DEFAULT_QUESTIONS_PAGE_SIZE,
  MAX_ATTACHMENTS_PER_TARGET,
  MAX_PAGE_SIZE,
  type AcceptAnswerPayload,
  type AskQuestionPayload,
  type AttachmentSummary,
  type KeysetPage,
  type PostAnswerPayload,
  type QuestionSort,
} from "@gibiverse/shared/types"
import { validateAttachmentFile } from "@gibiverse/shared/validation"
import { decodeKeysetCursor, encodeKeysetCursor } from "@gibiverse/shared/utils"
import { course } from "../../db/schema/academic.js"
import { user as studentTable } from "../../db/schema/auth.js"
import { qaAttachment } from "../../db/schema/qa-attachment.js"
import { question, answer } from "../../db/schema/question.js"
import {
  ok,
  err,
  type Db,
  type StudentIdentity,
  type Result,
  type DomainError,
} from "../../lib/result.js"
import {
  formatContentDisposition,
  sanitizeFileName,
} from "../../storage/signing.js"
import type { StorageProvider } from "../../storage/types.js"
import { signUploadToken } from "../course-materials/upload-token.js"
import {
  deletePendingKeysBestEffort,
  deletePromotedKeysBestEffort,
  prepareAttachments,
  questionAttachmentCountSql,
  READ_URL_TTL_SECONDS,
  UPLOAD_TOKEN_TTL_SECONDS,
  UPLOAD_URL_TTL_SECONDS,
  type AttachmentTarget,
  type AttachmentUploadIntentResult,
  type PreparedAttachment,
} from "./attachments.js"

export type { DomainError as QaError }
export type QaResult<T> = Result<T>

export type { AttachmentUploadIntentResult, QuestionSort }

type DbTransaction = Parameters<Parameters<Db["transaction"]>[0]>[0]

export type AskQuestionInput = {
  student: StudentIdentity
} & AskQuestionPayload

export type PostAnswerInput = {
  student: StudentIdentity
  questionId: string
} & PostAnswerPayload

export type AcceptAnswerInput = {
  student: StudentIdentity
  questionId: string
} & AcceptAnswerPayload

export type ListFilters = {
  universityId?: string
  departmentId?: string
  courseId?: string
  sort: QuestionSort
  unanswered?: boolean
  cursor?: string
  limit?: number
}

export function createQa(deps: {
  db: Db
  storage: StorageProvider
  signingSecret: string
}) {
  const { db, storage, signingSecret } = deps

  async function promoteAttachments(params: {
    tx: DbTransaction
    target: AttachmentTarget
    targetId: string
    attachments: PreparedAttachment[]
    promotedKeys: string[]
  }): Promise<void> {
    const { tx, target, targetId, attachments, promotedKeys } = params

    for (let index = 0; index < attachments.length; index += 1) {
      const attachment = attachments[index]
      if (!attachment) continue
      const attachmentId = randomUUID()
      const canonicalKey = `qa-attachments/${target}/${targetId}/${attachmentId}/${attachment.safeName}`
      promotedKeys.push(canonicalKey)

      await storage.copy(attachment.pendingKey, canonicalKey, {
        contentType: attachment.mimeType,
        contentDisposition: formatContentDisposition(
          "attachment",
          attachment.fileName
        ),
      })

      await tx.insert(qaAttachment).values({
        id: attachmentId,
        questionId: target === "question" ? targetId : null,
        answerId: target === "answer" ? targetId : null,
        filePath: canonicalKey,
        fileName: attachment.fileName,
        mimeType: attachment.mimeType,
        fileSize: attachment.fileSize,
        altText: attachment.altText,
        sortOrder: index,
      })
    }
  }

  async function createAttachmentUploadIntent(input: {
    student: StudentIdentity
    fileName: string
    mimeType: string
    fileSize: number
  }): Promise<QaResult<AttachmentUploadIntentResult>> {
    const fileName = input.fileName.trim()
    if (!fileName) {
      return err("validation", "File name is required")
    }

    const validation = validateAttachmentFile({
      name: fileName,
      size: input.fileSize,
      type: input.mimeType,
    })
    if (!validation.valid || !validation.normalizedMimeType) {
      return err("validation", validation.error ?? "Invalid Attachment")
    }

    const uploadId = randomUUID()
    const safeName = sanitizeFileName(fileName)
    const pendingKey = `pending/qa-attachments/${input.student.id}/${uploadId}/${safeName}`
    const normalizedMimeType = validation.normalizedMimeType

    const uploadUrl = await storage.getUploadUrl(pendingKey, {
      contentType: normalizedMimeType,
      contentLength: input.fileSize,
      expiresIn: UPLOAD_URL_TTL_SECONDS,
    })

    const nowSeconds = Math.floor(Date.now() / 1000)
    const uploadToken = signUploadToken(
      {
        studentId: input.student.id,
        pendingKey,
        fileName,
        mimeType: normalizedMimeType,
        fileSize: input.fileSize,
        expiresAt: nowSeconds + UPLOAD_TOKEN_TTL_SECONDS,
      },
      signingSecret
    )

    return ok({
      uploadUrl,
      uploadToken,
      expiresAt: new Date(
        (nowSeconds + UPLOAD_URL_TTL_SECONDS) * 1000
      ).toISOString(),
    })
  }

  async function ask(
    input: AskQuestionInput
  ): Promise<QaResult<typeof question.$inferSelect>> {
    const title = input.title?.trim()
    const body = input.body?.trim()
    const courseId = input.courseId?.trim()

    if (!title) {
      return err("validation", "Title is required")
    }
    if (!body) {
      return err("validation", "Body is required")
    }
    if (!courseId) {
      return err("validation", "Course is required")
    }

    if ((input.attachments?.length ?? 0) > MAX_ATTACHMENTS_PER_TARGET) {
      return err(
        "validation",
        `At most ${MAX_ATTACHMENTS_PER_TARGET} Attachments are allowed`
      )
    }

    const [existingCourse] = await db
      .select({ id: course.id })
      .from(course)
      .where(eq(course.id, courseId))
      .limit(1)

    if (!existingCourse) {
      return err("validation", "Course not found")
    }

    const prepared = await prepareAttachments({
      storage,
      signingSecret,
      student: input.student,
      attachments: input.attachments,
    })
    if (!prepared.ok) {
      return err(prepared.error.code, prepared.error.message)
    }

    const attachments = prepared.data
    const id = randomUUID()
    const promotedKeys: string[] = []

    try {
      const created = await db.transaction(async (tx) => {
        const [createdQuestion] = await tx
          .insert(question)
          .values({
            id,
            title,
            body,
            courseId,
            userId: input.student.id,
          })
          .returning()

        if (!createdQuestion) {
          throw new Error("Failed to create question")
        }

        await promoteAttachments({
          tx,
          target: "question",
          targetId: id,
          attachments,
          promotedKeys,
        })

        return createdQuestion
      })

      await deletePendingKeysBestEffort(
        storage,
        attachments.map((attachment) => attachment.pendingKey)
      )

      return ok(created)
    } catch (error) {
      await deletePromotedKeysBestEffort(storage, promotedKeys)
      throw error
    }
  }

  async function list(input: { filters: ListFilters }): Promise<
    QaResult<
      KeysetPage<{
        id: string
        title: string
        body: string
        createdAt: Date
        courseId: string
        courseCode: string
        courseName: string
        studentId: string
        studentName: string
        answerCount: number
        attachmentCount: number
      }>
    >
  > {
    const { filters } = input
    const sort: QuestionSort = filters.sort ?? "newest"
    const limit = Math.min(
      Math.max(filters.limit ?? DEFAULT_QUESTIONS_PAGE_SIZE, 1),
      MAX_PAGE_SIZE
    )

    const filterClauses: SQL[] = []
    if (filters.universityId) {
      filterClauses.push(eq(course.universityId, filters.universityId))
    }
    if (filters.courseId) {
      filterClauses.push(eq(question.courseId, filters.courseId))
    }
    if (filters.departmentId) {
      filterClauses.push(eq(course.departmentId, filters.departmentId))
    }
    if (filters.unanswered === true) {
      filterClauses.push(eq(question.answerCount, 0))
    }

    if (filters.cursor !== undefined) {
      const decoded = decodeKeysetCursor(filters.cursor)
      if (!decoded) {
        return err("validation", "Invalid cursor")
      }
      const cursorDate = new Date(decoded.createdAt)
      const cursorCondition =
        sort === "oldest"
          ? or(
              gt(question.createdAt, cursorDate),
              and(
                eq(question.createdAt, cursorDate),
                gt(question.id, decoded.id)
              )
            )
          : or(
              lt(question.createdAt, cursorDate),
              and(
                eq(question.createdAt, cursorDate),
                lt(question.id, decoded.id)
              )
            )
      if (cursorCondition) {
        filterClauses.push(cursorCondition)
      }
    }

    const orderBy =
      sort === "oldest"
        ? [asc(question.createdAt), asc(question.id)]
        : [desc(question.createdAt), desc(question.id)]

    const base = db
      .select({
        id: question.id,
        title: question.title,
        body: question.body,
        createdAt: question.createdAt,
        courseId: question.courseId,
        courseCode: course.code,
        courseName: course.name,
        studentId: question.userId,
        studentName: studentTable.name,
        answerCount: question.answerCount,
        attachmentCount: questionAttachmentCountSql,
      })
      .from(question)
      .innerJoin(course, eq(question.courseId, course.id))
      .innerJoin(studentTable, eq(question.userId, studentTable.id))

    const filtered =
      filterClauses.length > 0 ? base.where(and(...filterClauses)) : base

    const rows = await filtered.orderBy(...orderBy).limit(limit + 1)

    const hasMore = rows.length > limit
    const items = hasMore ? rows.slice(0, limit) : rows
    const lastItem = items[items.length - 1]
    const nextCursor =
      hasMore && lastItem
        ? encodeKeysetCursor({
            createdAt: lastItem.createdAt,
            id: lastItem.id,
          })
        : null

    return ok({ items, nextCursor, hasMore })
  }

  async function get(input: { questionId: string }) {
    const { questionId } = input

    const [qRow] = await db
      .select({
        id: question.id,
        title: question.title,
        body: question.body,
        createdAt: question.createdAt,
        updatedAt: question.updatedAt,
        courseId: question.courseId,
        courseCode: course.code,
        courseName: course.name,
        studentId: question.userId,
        studentName: studentTable.name,
        answerCount: question.answerCount,
        acceptedAnswerId: question.acceptedAnswerId,
      })
      .from(question)
      .innerJoin(course, eq(question.courseId, course.id))
      .innerJoin(studentTable, eq(question.userId, studentTable.id))
      .where(eq(question.id, questionId))
      .limit(1)

    if (!qRow) {
      return err("not_found", "Question not found")
    }

    const answers = await db
      .select({
        id: answer.id,
        body: answer.body,
        questionId: answer.questionId,
        studentId: answer.userId,
        studentName: studentTable.name,
        createdAt: answer.createdAt,
        updatedAt: answer.updatedAt,
      })
      .from(answer)
      .innerJoin(studentTable, eq(answer.userId, studentTable.id))
      .where(eq(answer.questionId, questionId))
      .orderBy(asc(answer.createdAt))

    const answerIds = answers.map((ans) => ans.id)
    const attachmentRows = await db
      .select({
        id: qaAttachment.id,
        questionId: qaAttachment.questionId,
        answerId: qaAttachment.answerId,
        filePath: qaAttachment.filePath,
        fileName: qaAttachment.fileName,
        mimeType: qaAttachment.mimeType,
        fileSize: qaAttachment.fileSize,
        altText: qaAttachment.altText,
        sortOrder: qaAttachment.sortOrder,
      })
      .from(qaAttachment)
      .where(
        answerIds.length > 0
          ? or(
              eq(qaAttachment.questionId, questionId),
              inArray(qaAttachment.answerId, answerIds)
            )
          : eq(qaAttachment.questionId, questionId)
      )
      .orderBy(
        asc(qaAttachment.sortOrder),
        asc(qaAttachment.createdAt),
        asc(qaAttachment.id)
      )

    const expiresAt = new Date(
      Date.now() + READ_URL_TTL_SECONDS * 1000
    ).toISOString()
    const attachmentSummaries = await Promise.all(
      attachmentRows.map(async (row) => {
        const url = await storage.getDownloadUrl(row.filePath, {
          expiresIn: READ_URL_TTL_SECONDS,
          disposition: "inline",
          fileName: row.fileName,
        })
        return {
          id: row.id,
          url,
          expiresAt,
          mimeType: row.mimeType,
          fileSize: row.fileSize,
          altText: row.altText,
          sortOrder: row.sortOrder,
          questionId: row.questionId,
          answerId: row.answerId,
        } satisfies AttachmentSummary & {
          questionId: string | null
          answerId: string | null
        }
      })
    )

    const questionAttachments: AttachmentSummary[] = []
    const answerAttachments = new Map<string, AttachmentSummary[]>()
    for (const row of attachmentSummaries) {
      const {
        questionId: targetQuestionId,
        answerId: targetAnswerId,
        ...summary
      } = row
      if (targetQuestionId === questionId) {
        questionAttachments.push(summary)
      } else if (targetAnswerId) {
        const list = answerAttachments.get(targetAnswerId) ?? []
        list.push(summary)
        answerAttachments.set(targetAnswerId, list)
      }
    }

    const answersWithAccepted = answers.map((ans) => ({
      ...ans,
      isAccepted: qRow.acceptedAnswerId === ans.id,
      attachments: answerAttachments.get(ans.id) ?? [],
    }))

    return ok({
      ...qRow,
      attachments: questionAttachments,
      answers: answersWithAccepted,
    })
  }

  async function postAnswer(input: PostAnswerInput) {
    const body = input.body?.trim()

    const [existingQuestion] = await db
      .select({ id: question.id })
      .from(question)
      .where(eq(question.id, input.questionId))
      .limit(1)

    if (!existingQuestion) {
      return err("not_found", "Question not found")
    }
    if (!body) {
      return err("validation", "Answer body is required")
    }
    if ((input.attachments?.length ?? 0) > MAX_ATTACHMENTS_PER_TARGET) {
      return err(
        "validation",
        `At most ${MAX_ATTACHMENTS_PER_TARGET} Attachments are allowed`
      )
    }

    const prepared = await prepareAttachments({
      storage,
      signingSecret,
      student: input.student,
      attachments: input.attachments,
    })
    if (!prepared.ok) {
      return err(prepared.error.code, prepared.error.message)
    }

    const attachments = prepared.data
    const promotedKeys: string[] = []
    type PostedAnswer = typeof answer.$inferSelect & {
      studentId: string
      studentName: string
      isAccepted: boolean
    }

    try {
      const outcome = await db.transaction(
        async (tx): Promise<Result<PostedAnswer>> => {
          const [lockedQuestion] = await tx
            .select({ id: question.id })
            .from(question)
            .where(eq(question.id, input.questionId))
            .for("update")

          if (!lockedQuestion) {
            return err("not_found", "Question not found")
          }

          const id = randomUUID()
          const [createdAnswer] = await tx
            .insert(answer)
            .values({
              id,
              body,
              questionId: input.questionId,
              userId: input.student.id,
            })
            .returning()

          if (!createdAnswer) {
            return err("validation", "Failed to create answer")
          }

          await tx
            .update(question)
            .set({ answerCount: sql`${question.answerCount} + 1` })
            .where(eq(question.id, input.questionId))

          await promoteAttachments({
            tx,
            target: "answer",
            targetId: id,
            attachments,
            promotedKeys,
          })

          return ok({
            ...createdAnswer,
            studentId: input.student.id,
            studentName: input.student.name,
            isAccepted: false,
          })
        }
      )

      if (!outcome.ok) {
        await deletePromotedKeysBestEffort(storage, promotedKeys)
        return err(outcome.error.code, outcome.error.message)
      }

      await deletePendingKeysBestEffort(
        storage,
        attachments.map((attachment) => attachment.pendingKey)
      )

      return outcome
    } catch (error) {
      await deletePromotedKeysBestEffort(storage, promotedKeys)
      throw error
    }
  }

  async function accept(input: AcceptAnswerInput) {
    const [existingQuestion] = await db
      .select({
        id: question.id,
        userId: question.userId,
        acceptedAnswerId: question.acceptedAnswerId,
      })
      .from(question)
      .where(eq(question.id, input.questionId))
      .limit(1)

    if (!existingQuestion) {
      return err("not_found", "Question not found")
    }

    if (existingQuestion.userId !== input.student.id) {
      return err("forbidden", "Only the question author can accept an answer")
    }

    const targetAnswerId =
      typeof input.answerId === "string" && input.answerId.trim().length > 0
        ? input.answerId.trim()
        : null

    let nextAcceptedId: string | null = null
    if (targetAnswerId) {
      if (existingQuestion.acceptedAnswerId === targetAnswerId) {
        nextAcceptedId = null
      } else {
        const [targetAnswer] = await db
          .select({ id: answer.id, questionId: answer.questionId })
          .from(answer)
          .where(eq(answer.id, targetAnswerId))
          .limit(1)

        if (!targetAnswer || targetAnswer.questionId !== input.questionId) {
          return err("validation", "Answer does not belong to this question")
        }
        nextAcceptedId = targetAnswerId
      }
    }

    const [updated] = await db
      .update(question)
      .set({ acceptedAnswerId: nextAcceptedId })
      .where(eq(question.id, input.questionId))
      .returning({
        id: question.id,
        acceptedAnswerId: question.acceptedAnswerId,
      })

    if (!updated) {
      return err("not_found", "Question not found")
    }

    return ok(updated)
  }

  return {
    list,
    get,
    ask,
    answer: postAnswer,
    accept,
    createAttachmentUploadIntent,
  }
}

export type Qa = ReturnType<typeof createQa>
