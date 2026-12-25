import { DELETED_USER_NAME } from "@gibiverse/shared/types"
import { count, desc, eq, sql } from "drizzle-orm"
import { course, university } from "../../db/schema/academic.js"
import { user as student } from "../../db/schema/auth.js"
import { question } from "../../db/schema/question.js"
import { courseMaterial } from "../../db/schema/course-material.js"
import { ok, type Db, type Result, type DomainError } from "../../lib/result.js"
import { questionAttachmentCountSql } from "../qa/attachments.js"

export type { DomainError as OverviewError }
export type OverviewResult<T> = Result<T>

function extractCount(result: unknown): number {
  const row = Array.isArray(result)
    ? result[0]
    : result &&
        typeof result === "object" &&
        "rows" in result &&
        Array.isArray(result.rows)
      ? result.rows[0]
      : undefined

  if (row && typeof row === "object" && "count" in row) {
    return Number(row.count ?? 0)
  }

  return 0
}

export function createOverview(deps: { db: Db }) {
  const { db } = deps

  async function getStats() {
    const [
      materialsCountResult,
      questionsCountResult,
      activeCoursesResult,
      recentCourseMaterials,
      recentQuestions,
    ] = await Promise.all([
      db.select({ count: count() }).from(courseMaterial),
      db.select({ count: count() }).from(question),
      db.execute<{ count: string | number }>(
        sql`SELECT COUNT(DISTINCT active.course_id)::int AS count FROM (
          SELECT ${courseMaterial.courseId} AS course_id FROM ${courseMaterial}
          UNION
          SELECT ${question.courseId} AS course_id FROM ${question}
        ) AS active`
      ),
      db
        .select({
          id: courseMaterial.id,
          title: courseMaterial.title,
          courseMaterialType: courseMaterial.courseMaterialType,
          academicPeriod: courseMaterial.academicPeriod,
          createdAt: courseMaterial.createdAt,
          courseId: courseMaterial.courseId,
          courseCode: course.code,
          courseName: course.name,
          universityId: course.universityId,
          universityName: university.name,
          departmentId: course.departmentId,
        })
        .from(courseMaterial)
        .innerJoin(course, eq(courseMaterial.courseId, course.id))
        .innerJoin(university, eq(course.universityId, university.id))
        .orderBy(desc(courseMaterial.createdAt))
        .limit(6),
      db
        .select({
          id: question.id,
          title: question.title,
          body: question.body,
          createdAt: question.createdAt,
          courseId: question.courseId,
          courseCode: course.code,
          courseName: course.name,
          studentId: question.userId,
          studentName: sql<string>`COALESCE(${student.name}, ${DELETED_USER_NAME})`,
          answerCount: question.answerCount,
          attachmentCount: questionAttachmentCountSql,
        })
        .from(question)
        .innerJoin(course, eq(question.courseId, course.id))
        .leftJoin(student, eq(question.userId, student.id))
        .orderBy(desc(question.createdAt), desc(question.id))
        .limit(6),
    ])

    const totalCourseMaterials = Number(materialsCountResult[0]?.count ?? 0)
    const totalQuestions = Number(questionsCountResult[0]?.count ?? 0)
    const activeCourses = extractCount(activeCoursesResult)

    return ok({
      stats: {
        totalCourseMaterials,
        totalQuestions,
        activeCourses,
      },
      recentCourseMaterials,
      recentQuestions,
    })
  }

  return {
    getStats,
  }
}

export type Overview = ReturnType<typeof createOverview>
