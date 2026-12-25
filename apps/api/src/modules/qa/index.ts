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
  DELETED_USER_NAME,
  MAX_ATTACHMENTS_PER_TARGET,
  MAX_PAGE_SIZE,
  type AcceptAnswerPayload,
  type AskQuestionPayload,
  type AttachmentSummary,
  type AttachmentUpdate,
  type KeysetPage,
  type PostAnswerPayload,
  type QuestionSort,
  type UpdateAnswerPayload,
  type UpdateQuestionPayload,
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
  deleteRemovedAttachmentKeysBestEffort,
  normalizeAttachmentAltText,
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

export type UpdateQuestionInput = {
  student: StudentIdentity
  questionId: string
} & UpdateQuestionPayload

export type UpdateAnswerInput = {
  student: StudentIdentity
  questionId: string
  answerId: string
} & UpdateAnswerPayload

export type DeleteQuestionInput = {
  student: StudentIdentity
  questionId: string
}

export type DeleteAnswerInput = {
  student: StudentIdentity
  questionId: string
  answerId: string
}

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
    sortOrderOffset?: number
  }): Promise<void> {
    const {
      tx,
      target,
      targetId,
      attachments,
      promotedKeys,
      sortOrderOffset = 0,
    } = params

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
        sortOrder: sortOrderOffset + index,
      })
    }
  }

  type ExistingAttachmentRow = {
    id: string
    filePath: string
    altText: string | null
    sortOrder: number
  }

  type AttachmentEditPlan = {
    removeIds: string[]
    removedKeys: string[]
    altTextUpdates: { id: string; altText: string | null }[]
    hasChanges: boolean
    sortOrderOffset: number
  }

  function planAttachmentEdits(params: {
    existing: ExistingAttachmentRow[]
    removeIds: string[] | undefined
    updates: AttachmentUpdate[] | undefined
    newAttachmentsCount: number
    notFoundMessage: string
  }): Result<AttachmentEditPlan> {
    const existingById = new Map(
      params.existing.map((row) => [row.id, row] as const)
    )
    const removeIds = params.removeIds ?? []
    const removeIdSet = new Set(removeIds)

    for (const id of removeIdSet) {
      if (!existingById.has(id)) {
        return err("validation", params.notFoundMessage)
      }
    }

    const altTextUpdates: { id: string; altText: string | null }[] = []
    for (const update of params.updates ?? []) {
      const existingRow = existingById.get(update.id)
      if (!existingRow) {
        return err("validation", params.notFoundMessage)
      }
      if (removeIdSet.has(update.id)) {
        return err(
          "validation",
          "An Attachment cannot be both removed and updated"
        )
      }
      const normalizedAltText = normalizeAttachmentAltText(update.altText)
      if (!normalizedAltText.ok) {
        return err(
          normalizedAltText.error.code,
          normalizedAltText.error.message
        )
      }
      if (existingRow.altText !== normalizedAltText.data) {
        altTextUpdates.push({
          id: update.id,
          altText: normalizedAltText.data,
        })
      }
    }

    const nextCount =
      params.existing.length - removeIdSet.size + params.newAttachmentsCount
    if (nextCount > MAX_ATTACHMENTS_PER_TARGET) {
      return err(
        "validation",
        `At most ${MAX_ATTACHMENTS_PER_TARGET} Attachments are allowed`
      )
    }

    const removedKeys = params.existing
      .filter((row) => removeIdSet.has(row.id))
      .map((row) => row.filePath)
    const maxSortOrder = params.existing.reduce(
      (max, row) => Math.max(max, row.sortOrder),
      -1
    )

    return ok({
      removeIds: [...removeIdSet],
      removedKeys,
      altTextUpdates,
      hasChanges:
        removeIdSet.size > 0 ||
        altTextUpdates.length > 0 ||
        params.newAttachmentsCount > 0,
      sortOrderOffset: maxSortOrder + 1,
    })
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
        studentId: string | null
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
        studentName: sql<string>`COALESCE(${studentTable.name}, ${DELETED_USER_NAME})`,
        answerCount: question.answerCount,
        attachmentCount: questionAttachmentCountSql,
      })
      .from(question)
      .innerJoin(course, eq(question.courseId, course.id))
      .leftJoin(studentTable, eq(question.userId, studentTable.id))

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
        editedAt: question.editedAt,
        courseId: question.courseId,
        universityId: course.universityId,
        courseCode: course.code,
        courseName: course.name,
        studentId: question.userId,
        studentName: sql<string>`COALESCE(${studentTable.name}, ${DELETED_USER_NAME})`,
        answerCount: question.answerCount,
        acceptedAnswerId: question.acceptedAnswerId,
      })
      .from(question)
      .innerJoin(course, eq(question.courseId, course.id))
      .leftJoin(studentTable, eq(question.userId, studentTable.id))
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
        studentName: sql<string>`COALESCE(${studentTable.name}, ${DELETED_USER_NAME})`,
        createdAt: answer.createdAt,
        updatedAt: answer.updatedAt,
        editedAt: answer.editedAt,
      })
      .from(answer)
      .leftJoin(studentTable, eq(answer.userId, studentTable.id))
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

  async function updateQuestion(input: UpdateQuestionInput) {
    const prepared = await prepareAttachments({
      storage,
      signingSecret,
      student: input.student,
      attachments: input.newAttachments,
    })
    if (!prepared.ok) {
      return err(prepared.error.code, prepared.error.message)
    }

    const newAttachments = prepared.data
    const promotedKeys: string[] = []
    const questionId = input.questionId

    try {
      const outcome = await db.transaction(
        async (tx): Promise<Result<{ removedKeys: string[] }>> => {
          const [existing] = await tx
            .select({
              id: question.id,
              title: question.title,
              body: question.body,
              courseId: question.courseId,
              userId: question.userId,
            })
            .from(question)
            .where(eq(question.id, questionId))
            .for("update")

          if (!existing) {
            return err("not_found", "Question not found")
          }
          if (existing.userId !== input.student.id) {
            return err(
              "forbidden",
              "Only the question author can edit this question"
            )
          }

          const existingAttachments = await tx
            .select({
              id: qaAttachment.id,
              filePath: qaAttachment.filePath,
              altText: qaAttachment.altText,
              sortOrder: qaAttachment.sortOrder,
            })
            .from(qaAttachment)
            .where(eq(qaAttachment.questionId, questionId))

          const attachmentPlan = planAttachmentEdits({
            existing: existingAttachments,
            removeIds: input.removeAttachmentIds,
            updates: input.updatedAttachments,
            newAttachmentsCount: newAttachments.length,
            notFoundMessage: "Attachment not found on this question",
          })
          if (!attachmentPlan.ok) {
            return err(attachmentPlan.error.code, attachmentPlan.error.message)
          }

          const nextTitle =
            input.title !== undefined ? input.title.trim() : existing.title
          const nextBody =
            input.body !== undefined ? input.body.trim() : existing.body
          const nextCourseId =
            input.courseId !== undefined
              ? input.courseId.trim()
              : existing.courseId

          if (!nextTitle) {
            return err("validation", "Title is required")
          }
          if (!nextBody) {
            return err("validation", "Question body is required")
          }
          if (!nextCourseId) {
            return err("validation", "Course is required")
          }

          const contentChanged =
            nextTitle !== existing.title ||
            nextBody !== existing.body ||
            nextCourseId !== existing.courseId
          const attachmentChanged = attachmentPlan.data.hasChanges

          if (!contentChanged && !attachmentChanged) {
            return ok({ removedKeys: [] })
          }

          if (nextCourseId !== existing.courseId) {
            const [existingCourse] = await tx
              .select({ id: course.id })
              .from(course)
              .where(eq(course.id, nextCourseId))
              .limit(1)
            if (!existingCourse) {
              return err("validation", "Course not found")
            }
          }

          await tx
            .update(question)
            .set({
              title: nextTitle,
              body: nextBody,
              courseId: nextCourseId,
              editedAt: new Date(),
            })
            .where(eq(question.id, questionId))

          if (attachmentPlan.data.removeIds.length > 0) {
            await tx
              .delete(qaAttachment)
              .where(
                and(
                  eq(qaAttachment.questionId, questionId),
                  inArray(qaAttachment.id, attachmentPlan.data.removeIds)
                )
              )
          }

          for (const update of attachmentPlan.data.altTextUpdates) {
            await tx
              .update(qaAttachment)
              .set({ altText: update.altText })
              .where(
                and(
                  eq(qaAttachment.id, update.id),
                  eq(qaAttachment.questionId, questionId)
                )
              )
          }

          await promoteAttachments({
            tx,
            target: "question",
            targetId: questionId,
            attachments: newAttachments,
            promotedKeys,
            sortOrderOffset: attachmentPlan.data.sortOrderOffset,
          })

          return ok({ removedKeys: attachmentPlan.data.removedKeys })
        }
      )

      if (!outcome.ok) {
        await deletePromotedKeysBestEffort(storage, promotedKeys)
        return err(outcome.error.code, outcome.error.message)
      }

      await deletePendingKeysBestEffort(
        storage,
        newAttachments.map((attachment) => attachment.pendingKey)
      )
      await deleteRemovedAttachmentKeysBestEffort(storage, {
        keys: outcome.data.removedKeys,
        entityType: "question",
        entityId: questionId,
      })

      return get({ questionId })
    } catch (error) {
      await deletePromotedKeysBestEffort(storage, promotedKeys)
      throw error
    }
  }

  async function deleteQuestion(input: DeleteQuestionInput) {
    const questionId = input.questionId

    const outcome = await db.transaction(
      async (tx): Promise<Result<string[]>> => {
        const [existing] = await tx
          .select({
            id: question.id,
            userId: question.userId,
            answerCount: question.answerCount,
          })
          .from(question)
          .where(eq(question.id, questionId))
          .for("update")

        if (!existing) {
          return err("not_found", "Question not found")
        }
        if (existing.userId !== input.student.id) {
          return err(
            "forbidden",
            "Only the question author can delete this question"
          )
        }
        if (existing.answerCount > 0) {
          return err("conflict", "Cannot delete a question that has answers")
        }

        const questionAttachments = await tx
          .select({ filePath: qaAttachment.filePath })
          .from(qaAttachment)
          .where(eq(qaAttachment.questionId, questionId))

        const answerRows = await tx
          .select({ id: answer.id })
          .from(answer)
          .where(eq(answer.questionId, questionId))

        const answerAttachments =
          answerRows.length > 0
            ? await tx
                .select({ filePath: qaAttachment.filePath })
                .from(qaAttachment)
                .where(
                  inArray(
                    qaAttachment.answerId,
                    answerRows.map((row) => row.id)
                  )
                )
            : []

        await tx.delete(question).where(eq(question.id, questionId))

        return ok(
          [...questionAttachments, ...answerAttachments].map(
            (row) => row.filePath
          )
        )
      }
    )

    if (!outcome.ok) {
      return err(outcome.error.code, outcome.error.message)
    }

    await deleteRemovedAttachmentKeysBestEffort(storage, {
      keys: outcome.data,
      entityType: "question",
      entityId: questionId,
    })

    return ok(undefined)
  }

  async function loadAnswerDetail(params: {
    questionId: string
    answerId: string
  }) {
    const [qRow] = await db
      .select({ acceptedAnswerId: question.acceptedAnswerId })
      .from(question)
      .where(eq(question.id, params.questionId))
      .limit(1)

    if (!qRow) {
      return err("not_found", "Question not found")
    }

    const [row] = await db
      .select({
        id: answer.id,
        body: answer.body,
        questionId: answer.questionId,
        studentId: answer.userId,
        studentName: sql<string>`COALESCE(${studentTable.name}, ${DELETED_USER_NAME})`,
        createdAt: answer.createdAt,
        updatedAt: answer.updatedAt,
        editedAt: answer.editedAt,
      })
      .from(answer)
      .leftJoin(studentTable, eq(answer.userId, studentTable.id))
      .where(
        and(
          eq(answer.id, params.answerId),
          eq(answer.questionId, params.questionId)
        )
      )
      .limit(1)

    if (!row) {
      return err("not_found", "Answer not found")
    }

    const attachmentRows = await db
      .select({
        id: qaAttachment.id,
        filePath: qaAttachment.filePath,
        fileName: qaAttachment.fileName,
        mimeType: qaAttachment.mimeType,
        fileSize: qaAttachment.fileSize,
        altText: qaAttachment.altText,
        sortOrder: qaAttachment.sortOrder,
      })
      .from(qaAttachment)
      .where(eq(qaAttachment.answerId, params.answerId))
      .orderBy(
        asc(qaAttachment.sortOrder),
        asc(qaAttachment.createdAt),
        asc(qaAttachment.id)
      )

    const expiresAt = new Date(
      Date.now() + READ_URL_TTL_SECONDS * 1000
    ).toISOString()
    const attachments = await Promise.all(
      attachmentRows.map(async (attachmentRow) => {
        const url = await storage.getDownloadUrl(attachmentRow.filePath, {
          expiresIn: READ_URL_TTL_SECONDS,
          disposition: "inline",
          fileName: attachmentRow.fileName,
        })
        return {
          id: attachmentRow.id,
          url,
          expiresAt,
          mimeType: attachmentRow.mimeType,
          fileSize: attachmentRow.fileSize,
          altText: attachmentRow.altText,
          sortOrder: attachmentRow.sortOrder,
        } satisfies AttachmentSummary
      })
    )

    return ok({
      ...row,
      isAccepted: qRow.acceptedAnswerId === row.id,
      attachments,
    })
  }

  async function updateAnswer(input: UpdateAnswerInput) {
    const prepared = await prepareAttachments({
      storage,
      signingSecret,
      student: input.student,
      attachments: input.newAttachments,
    })
    if (!prepared.ok) {
      return err(prepared.error.code, prepared.error.message)
    }

    const newAttachments = prepared.data
    const promotedKeys: string[] = []
    const { questionId, answerId } = input

    try {
      const outcome = await db.transaction(
        async (tx): Promise<Result<{ removedKeys: string[] }>> => {
          const [lockedQuestion] = await tx
            .select({ id: question.id })
            .from(question)
            .where(eq(question.id, questionId))
            .for("update")

          if (!lockedQuestion) {
            return err("not_found", "Question not found")
          }

          const [existingAnswer] = await tx
            .select({
              id: answer.id,
              body: answer.body,
              questionId: answer.questionId,
              userId: answer.userId,
            })
            .from(answer)
            .where(eq(answer.id, answerId))
            .for("update")

          if (!existingAnswer || existingAnswer.questionId !== questionId) {
            return err("not_found", "Answer not found")
          }
          if (existingAnswer.userId !== input.student.id) {
            return err(
              "forbidden",
              "Only the answer author can edit this answer"
            )
          }

          const existingAttachments = await tx
            .select({
              id: qaAttachment.id,
              filePath: qaAttachment.filePath,
              altText: qaAttachment.altText,
              sortOrder: qaAttachment.sortOrder,
            })
            .from(qaAttachment)
            .where(eq(qaAttachment.answerId, answerId))

          const attachmentPlan = planAttachmentEdits({
            existing: existingAttachments,
            removeIds: input.removeAttachmentIds,
            updates: input.updatedAttachments,
            newAttachmentsCount: newAttachments.length,
            notFoundMessage: "Attachment not found on this answer",
          })
          if (!attachmentPlan.ok) {
            return err(attachmentPlan.error.code, attachmentPlan.error.message)
          }

          const nextBody =
            input.body !== undefined ? input.body.trim() : existingAnswer.body

          if (!nextBody) {
            return err("validation", "Answer body cannot be empty")
          }

          const contentChanged = nextBody !== existingAnswer.body
          const attachmentChanged = attachmentPlan.data.hasChanges

          if (!contentChanged && !attachmentChanged) {
            return ok({ removedKeys: [] })
          }

          await tx
            .update(answer)
            .set({ body: nextBody, editedAt: new Date() })
            .where(eq(answer.id, answerId))

          if (attachmentPlan.data.removeIds.length > 0) {
            await tx
              .delete(qaAttachment)
              .where(
                and(
                  eq(qaAttachment.answerId, answerId),
                  inArray(qaAttachment.id, attachmentPlan.data.removeIds)
                )
              )
          }

          for (const update of attachmentPlan.data.altTextUpdates) {
            await tx
              .update(qaAttachment)
              .set({ altText: update.altText })
              .where(
                and(
                  eq(qaAttachment.id, update.id),
                  eq(qaAttachment.answerId, answerId)
                )
              )
          }

          await promoteAttachments({
            tx,
            target: "answer",
            targetId: answerId,
            attachments: newAttachments,
            promotedKeys,
            sortOrderOffset: attachmentPlan.data.sortOrderOffset,
          })

          return ok({ removedKeys: attachmentPlan.data.removedKeys })
        }
      )

      if (!outcome.ok) {
        await deletePromotedKeysBestEffort(storage, promotedKeys)
        return err(outcome.error.code, outcome.error.message)
      }

      await deletePendingKeysBestEffort(
        storage,
        newAttachments.map((attachment) => attachment.pendingKey)
      )
      await deleteRemovedAttachmentKeysBestEffort(storage, {
        keys: outcome.data.removedKeys,
        entityType: "answer",
        entityId: answerId,
        questionId,
      })

      return loadAnswerDetail({ questionId, answerId })
    } catch (error) {
      await deletePromotedKeysBestEffort(storage, promotedKeys)
      throw error
    }
  }

  async function deleteAnswer(input: DeleteAnswerInput) {
    const { questionId, answerId } = input

    const outcome = await db.transaction(
      async (tx): Promise<Result<string[]>> => {
        const [lockedQuestion] = await tx
          .select({ id: question.id })
          .from(question)
          .where(eq(question.id, questionId))
          .for("update")

        if (!lockedQuestion) {
          return err("not_found", "Question not found")
        }

        const [existingAnswer] = await tx
          .select({
            id: answer.id,
            questionId: answer.questionId,
            userId: answer.userId,
          })
          .from(answer)
          .where(eq(answer.id, answerId))
          .for("update")

        if (!existingAnswer || existingAnswer.questionId !== questionId) {
          return err("not_found", "Answer not found")
        }
        if (existingAnswer.userId !== input.student.id) {
          return err(
            "forbidden",
            "Only the answer author can delete this answer"
          )
        }

        const attachmentRows = await tx
          .select({ filePath: qaAttachment.filePath })
          .from(qaAttachment)
          .where(eq(qaAttachment.answerId, answerId))

        await tx
          .delete(answer)
          .where(
            and(eq(answer.id, answerId), eq(answer.questionId, questionId))
          )

        await tx
          .update(question)
          .set({
            answerCount: sql<number>`GREATEST(${question.answerCount} - 1, 0)`,
          })
          .where(eq(question.id, questionId))

        return ok(attachmentRows.map((row) => row.filePath))
      }
    )

    if (!outcome.ok) {
      return err(outcome.error.code, outcome.error.message)
    }

    await deleteRemovedAttachmentKeysBestEffort(storage, {
      keys: outcome.data,
      entityType: "answer",
      entityId: answerId,
      questionId,
    })

    return ok(undefined)
  }

  return {
    list,
    get,
    ask,
    answer: postAnswer,
    accept,
    updateQuestion,
    deleteQuestion,
    updateAnswer,
    deleteAnswer,
    createAttachmentUploadIntent,
  }
}

export type Qa = ReturnType<typeof createQa>
