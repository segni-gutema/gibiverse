import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  COURSE_MATERIAL_TYPES,
  type AttachmentSummary,
  type CourseMaterialType,
  type DashboardAnswerItem,
  type DashboardCounts,
  type DashboardCourseMaterialItem,
  type DashboardCourseOption,
  type DashboardListResponse,
  type DashboardQuestionItem,
} from "@gibiverse/shared/types"
import type {
  DashboardAnswersQuery,
  DashboardMaterialsQuery,
  DashboardQuestionsQuery,
} from "@gibiverse/shared/validation"
import { course, university } from "../../db/schema/academic.js"
import { courseMaterial } from "../../db/schema/course-material.js"
import { qaAttachment } from "../../db/schema/qa-attachment.js"
import { answer, question } from "../../db/schema/question.js"
import type { Db, StudentIdentity } from "../../lib/result.js"
import type { StorageProvider } from "../../storage/types.js"
import { READ_URL_TTL_SECONDS } from "../qa/attachments.js"

function escapeLike(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("%", "\\%")
    .replaceAll("_", "\\_")
}

function containsPattern(query: string): string {
  return `%${escapeLike(query.toLowerCase())}%`
}

function toCourseMaterialType(value: string): CourseMaterialType {
  return COURSE_MATERIAL_TYPES.find((item) => item === value) ?? "other"
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value
}

function toNullableIso(value: Date | string | null): string | null {
  if (!value) return null
  return value instanceof Date ? value.toISOString() : value
}

export function createDashboard(deps: { db: Db; storage: StorageProvider }) {
  const { db, storage } = deps

  async function getCounts(studentId: string): Promise<DashboardCounts> {
    const [row] = await db
      .select({
        materials: sql<number>`(SELECT COUNT(*)::int FROM ${courseMaterial} WHERE ${courseMaterial.userId} = ${studentId})`,
        questions: sql<number>`(SELECT COUNT(*)::int FROM ${question} WHERE ${question.userId} = ${studentId})`,
        answers: sql<number>`(SELECT COUNT(*)::int FROM ${answer} WHERE ${answer.userId} = ${studentId})`,
      })
      .from(sql`(SELECT 1) AS _counts`)

    return {
      materials: Number(row?.materials ?? 0),
      questions: Number(row?.questions ?? 0),
      answers: Number(row?.answers ?? 0),
    }
  }

  async function loadAttachmentsMap(params: {
    target: "question" | "answer"
    ids: string[]
  }): Promise<Map<string, AttachmentSummary[]>> {
    const map = new Map<string, AttachmentSummary[]>()
    if (params.ids.length === 0) return map

    const targetColumn =
      params.target === "question"
        ? qaAttachment.questionId
        : qaAttachment.answerId

    const rows = await db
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
      .where(inArray(targetColumn, params.ids))
      .orderBy(
        asc(qaAttachment.sortOrder),
        asc(qaAttachment.createdAt),
        asc(qaAttachment.id)
      )

    if (rows.length === 0) return map

    const expiresAt = new Date(
      Date.now() + READ_URL_TTL_SECONDS * 1000
    ).toISOString()

    const summaries = await Promise.all(
      rows.map(async (row) => {
        const url = await storage.getDownloadUrl(row.filePath, {
          expiresIn: READ_URL_TTL_SECONDS,
          disposition: "inline",
          fileName: row.fileName,
        })
        const ownerId =
          params.target === "question" ? row.questionId : row.answerId
        return {
          ownerId,
          summary: {
            id: row.id,
            url,
            expiresAt,
            mimeType: row.mimeType,
            fileSize: row.fileSize,
            altText: row.altText,
            sortOrder: row.sortOrder,
          } satisfies AttachmentSummary,
        }
      })
    )

    for (const entry of summaries) {
      if (!entry.ownerId) continue
      const existing = map.get(entry.ownerId) ?? []
      existing.push(entry.summary)
      map.set(entry.ownerId, existing)
    }

    return map
  }

  async function listCourseMaterials(params: {
    student: StudentIdentity
    query: DashboardMaterialsQuery
  }): Promise<DashboardListResponse<DashboardCourseMaterialItem>> {
    const { student, query } = params
    const { page, pageSize } = query
    const offset = (page - 1) * pageSize

    const conditions: SQL[] = [eq(courseMaterial.userId, student.id)]
    if (query.course) {
      conditions.push(eq(courseMaterial.courseId, query.course))
    }
    if (query.type) {
      conditions.push(eq(courseMaterial.courseMaterialType, query.type))
    }
    if (query.q) {
      const pattern = containsPattern(query.q)
      conditions.push(
        or(
          sql`${courseMaterial.title} ILIKE ${pattern} ESCAPE '\\'`,
          sql`${course.code} ILIKE ${pattern} ESCAPE '\\'`,
          sql`${courseMaterial.academicPeriod} ILIKE ${pattern} ESCAPE '\\'`
        )!
      )
    }

    const whereClause = and(...conditions)
    const orderBy =
      query.sort === "oldest"
        ? [asc(courseMaterial.createdAt), asc(courseMaterial.id)]
        : query.sort === "title-asc"
          ? [
              asc(sql`lower(${courseMaterial.title})`),
              desc(courseMaterial.createdAt),
              desc(courseMaterial.id),
            ]
          : [desc(courseMaterial.createdAt), desc(courseMaterial.id)]

    const [counts, courseRows, totalRows, rows] = await Promise.all([
      getCounts(student.id),
      db
        .selectDistinct({
          id: course.id,
          code: course.code,
          name: course.name,
        })
        .from(courseMaterial)
        .innerJoin(course, eq(courseMaterial.courseId, course.id))
        .where(eq(courseMaterial.userId, student.id))
        .orderBy(asc(course.code)),
      db
        .select({ total: sql<number>`COUNT(*)::int` })
        .from(courseMaterial)
        .innerJoin(course, eq(courseMaterial.courseId, course.id))
        .where(whereClause),
      db
        .select({
          id: courseMaterial.id,
          title: courseMaterial.title,
          courseMaterialType: courseMaterial.courseMaterialType,
          academicPeriod: courseMaterial.academicPeriod,
          fileName: courseMaterial.fileName,
          mimeType: courseMaterial.mimeType,
          fileSize: courseMaterial.fileSize,
          courseId: course.id,
          courseCode: course.code,
          courseName: course.name,
          universityId: university.id,
          universityName: university.name,
          createdAt: courseMaterial.createdAt,
          updatedAt: courseMaterial.updatedAt,
          editedAt: courseMaterial.editedAt,
        })
        .from(courseMaterial)
        .innerJoin(course, eq(courseMaterial.courseId, course.id))
        .innerJoin(university, eq(course.universityId, university.id))
        .where(whereClause)
        .orderBy(...orderBy)
        .limit(pageSize)
        .offset(offset),
    ])

    const total = Number(totalRows[0]?.total ?? 0)
    const totalPages = Math.max(1, Math.ceil(total / pageSize))
    const courses: DashboardCourseOption[] = courseRows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
    }))

    const items: DashboardCourseMaterialItem[] = rows.map((row) => ({
      id: row.id,
      title: row.title,
      courseMaterialType: toCourseMaterialType(row.courseMaterialType),
      academicPeriod: row.academicPeriod,
      fileName: row.fileName,
      mimeType: row.mimeType,
      fileSize: row.fileSize,
      courseId: row.courseId,
      courseCode: row.courseCode,
      courseName: row.courseName,
      universityId: row.universityId,
      universityName: row.universityName,
      createdAt: toIso(row.createdAt),
      updatedAt: toIso(row.updatedAt),
      editedAt: toNullableIso(row.editedAt),
    }))

    return {
      items,
      page,
      pageSize,
      total,
      totalPages,
      hasMore: page < totalPages,
      counts,
      courses,
    }
  }

  async function listQuestions(params: {
    student: StudentIdentity
    query: DashboardQuestionsQuery
  }): Promise<DashboardListResponse<DashboardQuestionItem>> {
    const { student, query } = params
    const { page, pageSize } = query
    const offset = (page - 1) * pageSize

    const conditions: SQL[] = [eq(question.userId, student.id)]
    if (query.course) {
      conditions.push(eq(question.courseId, query.course))
    }
    if (query.status === "accepted") {
      conditions.push(isNotNull(question.acceptedAnswerId))
    } else if (query.status === "open") {
      conditions.push(isNull(question.acceptedAnswerId))
    } else if (query.status === "unanswered") {
      conditions.push(eq(question.answerCount, 0))
    }
    if (query.q) {
      const pattern = containsPattern(query.q)
      conditions.push(
        or(
          sql`${question.title} ILIKE ${pattern} ESCAPE '\\'`,
          sql`${question.body} ILIKE ${pattern} ESCAPE '\\'`,
          sql`${course.code} ILIKE ${pattern} ESCAPE '\\'`
        )!
      )
    }

    const whereClause = and(...conditions)
    const orderBy =
      query.sort === "oldest"
        ? [asc(question.createdAt), asc(question.id)]
        : query.sort === "most-answers"
          ? [
              desc(question.answerCount),
              desc(question.createdAt),
              desc(question.id),
            ]
          : [desc(question.createdAt), desc(question.id)]

    const [counts, courseRows, totalRows, rows] = await Promise.all([
      getCounts(student.id),
      db
        .selectDistinct({
          id: course.id,
          code: course.code,
          name: course.name,
        })
        .from(question)
        .innerJoin(course, eq(question.courseId, course.id))
        .where(eq(question.userId, student.id))
        .orderBy(asc(course.code)),
      db
        .select({ total: sql<number>`COUNT(*)::int` })
        .from(question)
        .innerJoin(course, eq(question.courseId, course.id))
        .where(whereClause),
      db
        .select({
          id: question.id,
          title: question.title,
          body: question.body,
          courseId: course.id,
          courseCode: course.code,
          courseName: course.name,
          universityId: university.id,
          universityName: university.name,
          answerCount: question.answerCount,
          acceptedAnswerId: question.acceptedAnswerId,
          createdAt: question.createdAt,
          updatedAt: question.updatedAt,
          editedAt: question.editedAt,
        })
        .from(question)
        .innerJoin(course, eq(question.courseId, course.id))
        .innerJoin(university, eq(course.universityId, university.id))
        .where(whereClause)
        .orderBy(...orderBy)
        .limit(pageSize)
        .offset(offset),
    ])

    const attachmentsByQuestion = await loadAttachmentsMap({
      target: "question",
      ids: rows.map((row) => row.id),
    })

    const total = Number(totalRows[0]?.total ?? 0)
    const totalPages = Math.max(1, Math.ceil(total / pageSize))
    const courses: DashboardCourseOption[] = courseRows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
    }))

    const items: DashboardQuestionItem[] = rows.map((row) => {
      const attachments = attachmentsByQuestion.get(row.id) ?? []
      return {
        id: row.id,
        title: row.title,
        body: row.body,
        courseId: row.courseId,
        courseCode: row.courseCode,
        courseName: row.courseName,
        universityId: row.universityId,
        universityName: row.universityName,
        answerCount: row.answerCount,
        acceptedAnswerId: row.acceptedAnswerId,
        attachmentCount: attachments.length,
        attachments,
        createdAt: toIso(row.createdAt),
        updatedAt: toIso(row.updatedAt),
        editedAt: toNullableIso(row.editedAt),
      }
    })

    return {
      items,
      page,
      pageSize,
      total,
      totalPages,
      hasMore: page < totalPages,
      counts,
      courses,
    }
  }

  async function listAnswers(params: {
    student: StudentIdentity
    query: DashboardAnswersQuery
  }): Promise<DashboardListResponse<DashboardAnswerItem>> {
    const { student, query } = params
    const { page, pageSize } = query
    const offset = (page - 1) * pageSize

    const conditions: SQL[] = [eq(answer.userId, student.id)]
    if (query.course) {
      conditions.push(eq(question.courseId, query.course))
    }
    if (query.status === "accepted") {
      conditions.push(eq(question.acceptedAnswerId, answer.id))
    }
    if (query.q) {
      const pattern = containsPattern(query.q)
      conditions.push(
        or(
          sql`${question.title} ILIKE ${pattern} ESCAPE '\\'`,
          sql`${answer.body} ILIKE ${pattern} ESCAPE '\\'`,
          sql`${course.code} ILIKE ${pattern} ESCAPE '\\'`
        )!
      )
    }

    const whereClause = and(...conditions)
    const orderBy =
      query.sort === "oldest"
        ? [asc(answer.createdAt), asc(answer.id)]
        : query.sort === "accepted-first"
          ? [
              asc(
                sql`CASE WHEN ${question.acceptedAnswerId} = ${answer.id} THEN 0 ELSE 1 END`
              ),
              desc(answer.createdAt),
              desc(answer.id),
            ]
          : [desc(answer.createdAt), desc(answer.id)]

    const [counts, courseRows, totalRows, rows] = await Promise.all([
      getCounts(student.id),
      db
        .selectDistinct({
          id: course.id,
          code: course.code,
          name: course.name,
        })
        .from(answer)
        .innerJoin(question, eq(answer.questionId, question.id))
        .innerJoin(course, eq(question.courseId, course.id))
        .where(eq(answer.userId, student.id))
        .orderBy(asc(course.code)),
      db
        .select({ total: sql<number>`COUNT(*)::int` })
        .from(answer)
        .innerJoin(question, eq(answer.questionId, question.id))
        .innerJoin(course, eq(question.courseId, course.id))
        .where(whereClause),
      db
        .select({
          id: answer.id,
          body: answer.body,
          questionId: question.id,
          questionTitle: question.title,
          acceptedAnswerId: question.acceptedAnswerId,
          courseId: course.id,
          courseCode: course.code,
          courseName: course.name,
          universityId: university.id,
          universityName: university.name,
          createdAt: answer.createdAt,
          updatedAt: answer.updatedAt,
          editedAt: answer.editedAt,
        })
        .from(answer)
        .innerJoin(question, eq(answer.questionId, question.id))
        .innerJoin(course, eq(question.courseId, course.id))
        .innerJoin(university, eq(course.universityId, university.id))
        .where(whereClause)
        .orderBy(...orderBy)
        .limit(pageSize)
        .offset(offset),
    ])

    const attachmentsByAnswer = await loadAttachmentsMap({
      target: "answer",
      ids: rows.map((row) => row.id),
    })

    const total = Number(totalRows[0]?.total ?? 0)
    const totalPages = Math.max(1, Math.ceil(total / pageSize))
    const courses: DashboardCourseOption[] = courseRows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
    }))

    const items: DashboardAnswerItem[] = rows.map((row) => {
      const attachments = attachmentsByAnswer.get(row.id) ?? []
      return {
        id: row.id,
        body: row.body,
        questionId: row.questionId,
        questionTitle: row.questionTitle,
        courseId: row.courseId,
        courseCode: row.courseCode,
        courseName: row.courseName,
        universityId: row.universityId,
        universityName: row.universityName,
        isAccepted: row.acceptedAnswerId === row.id,
        studentName: student.name,
        attachmentCount: attachments.length,
        attachments,
        createdAt: toIso(row.createdAt),
        updatedAt: toIso(row.updatedAt),
        editedAt: toNullableIso(row.editedAt),
      }
    })

    return {
      items,
      page,
      pageSize,
      total,
      totalPages,
      hasMore: page < totalPages,
      counts,
      courses,
    }
  }

  return {
    getCounts,
    listCourseMaterials,
    listQuestions,
    listAnswers,
  }
}
