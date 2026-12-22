import { randomUUID } from "node:crypto"
import { and, asc, desc, eq, gt, lt, or, sql, type SQL } from "drizzle-orm"
import {
  DEFAULT_QUESTIONS_PAGE_SIZE,
  MAX_PAGE_SIZE,
  type QuestionSort,
  type AskQuestionPayload,
  type PostAnswerPayload,
  type AcceptAnswerPayload,
  type KeysetPage,
} from "@gibiverse/shared/types"
import { decodeKeysetCursor, encodeKeysetCursor } from "@gibiverse/shared/utils"
import { course } from "../../db/schema/academic.js"
import { user as studentTable } from "../../db/schema/auth.js"
import { question, answer } from "../../db/schema/question.js"
import {
  ok,
  err,
  type Db,
  type StudentIdentity,
  type Result,
  type DomainError,
} from "../../lib/result.js"

export type { DomainError as QaError }
export type QaResult<T> = Result<T>

export type { QuestionSort }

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

export function createQa(deps: { db: Db }) {
  const { db } = deps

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

    const [existingCourse] = await db
      .select({ id: course.id })
      .from(course)
      .where(eq(course.id, courseId))
      .limit(1)

    if (!existingCourse) {
      return err("validation", "Course not found")
    }

    const id = randomUUID()
    const [created] = await db
      .insert(question)
      .values({
        id,
        title,
        body,
        courseId,
        userId: input.student.id,
      })
      .returning()

    if (!created) {
      return err("validation", "Failed to create question")
    }

    return ok(created)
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
    const answersWithAccepted = answers.map((ans) => ({
      ...ans,
      isAccepted: qRow.acceptedAnswerId === ans.id,
    }))

    return ok({
      ...qRow,
      answers: answersWithAccepted,
    })
  }

  async function postAnswer(input: PostAnswerInput) {
    const body = input.body?.trim()

    return await db.transaction(async (tx) => {
      const [existingQuestion] = await tx
        .select({ id: question.id })
        .from(question)
        .where(eq(question.id, input.questionId))
        .for("update")

      if (!existingQuestion) {
        return err("not_found", "Question not found")
      }

      if (!body) {
        return err("validation", "Answer body is required")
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

      return ok({
        ...createdAnswer,
        studentId: input.student.id,
        studentName: input.student.name,
        isAccepted: false,
      })
    })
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
  }
}

export type Qa = ReturnType<typeof createQa>
