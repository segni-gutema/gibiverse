import { and, asc, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm"
import type {
  CourseDetailsData,
  CourseSummary,
  OffsetPage,
} from "@gibiverse/shared/types"
import {
  DEFAULT_SEARCH_COURSES_PAGE_SIZE,
  MAX_PAGE_SIZE,
  OFFSET_MAX_PAGE,
  SEARCH_COUNT_CAP,
  SEARCH_TRIGRAM_MIN_LENGTH,
  SEARCH_TRIGRAM_THRESHOLD,
} from "@gibiverse/shared/types"
import { university, department, course } from "../../db/schema/academic.js"
import { courseMaterial } from "../../db/schema/course-material.js"
import { question } from "../../db/schema/question.js"
import {
  ok,
  err,
  type Db,
  type Result,
  type DomainError,
} from "../../lib/result.js"

export type { DomainError as AcademicError }
export type AcademicResult<T> = Result<T>

export type CourseSort = "relevance" | "code-asc" | "materials-desc" | "qa-desc"

export const materialsCountSql = sql<number>`COALESCE((SELECT COUNT(*)::int FROM ${courseMaterial} WHERE ${courseMaterial.courseId} = ${course.id}), 0)`
export const questionsCountSql = sql<number>`COALESCE((SELECT COUNT(*)::int FROM ${question} WHERE ${question.courseId} = ${course.id}), 0)`

export const courseWithCountsProjection = {
  id: course.id,
  name: course.name,
  code: course.code,
  universityId: course.universityId,
  universityName: university.name,
  departmentId: course.departmentId,
  departmentName: department.name,
  materialsCount: materialsCountSql,
  questionsCount: questionsCountSql,
}

/**
 * Shared query builder for courses joined with university, department, and
 * correlated material/question counts. Reused by the Search module.
 */
export function courseWithCounts(db: Db) {
  return db
    .select(courseWithCountsProjection)
    .from(course)
    .innerJoin(university, eq(course.universityId, university.id))
    .innerJoin(department, eq(course.departmentId, department.id))
}

export function formatCourseSummary(row: {
  id: string
  name: string
  code: string
  universityId: string
  universityName: string
  departmentId: string
  departmentName: string
  materialsCount: number | null | undefined
  questionsCount: number | null | undefined
}): CourseSummary {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    universityId: row.universityId,
    universityName: row.universityName,
    departmentId: row.departmentId,
    departmentName: row.departmentName,
    materialsCount: Number(row.materialsCount ?? 0),
    questionsCount: Number(row.questionsCount ?? 0),
  }
}

function escapeLike(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("%", "\\%")
    .replaceAll("_", "\\_")
}

function buildLikePatterns(trimmedQuery: string) {
  const lower = trimmedQuery.toLowerCase()
  const escaped = escapeLike(lower)
  return {
    lowerQuery: lower,
    prefixPattern: `${escaped}%`,
    containsPattern: `%${escaped}%`,
  }
}

function courseFtsCondition(trimmedQuery: string, prefixPattern: string): SQL {
  return or(
    sql`${course}.search_vector @@ websearch_to_tsquery('english', ${trimmedQuery})`,
    sql`lower(${course.code}) LIKE ${prefixPattern} ESCAPE '\\'`
  )!
}

function courseFuzzyCondition(
  trimmedQuery: string,
  containsPattern: string
): SQL {
  return or(
    sql`similarity(${course.code}, ${trimmedQuery}) >= ${SEARCH_TRIGRAM_THRESHOLD}`,
    sql`similarity(${course.name}, ${trimmedQuery}) >= ${SEARCH_TRIGRAM_THRESHOLD}`,
    ilike(course.code, containsPattern),
    ilike(course.name, containsPattern)
  )!
}

function codeRankSql(lowerQuery: string, prefixPattern: string): SQL {
  return sql`CASE
    WHEN lower(${course.code}) = ${lowerQuery} THEN 3
    WHEN lower(${course.code}) LIKE ${prefixPattern} ESCAPE '\\' THEN 2
    ELSE 0
  END`
}

function extractCappedCount(result: unknown): number {
  const rows = Array.isArray(result)
    ? result
    : result &&
        typeof result === "object" &&
        "rows" in result &&
        Array.isArray(result.rows)
      ? result.rows
      : []
  const row = rows[0]
  if (row && typeof row === "object" && "count" in row) {
    return Number(row.count ?? 0)
  }
  return 0
}

function clampPage(page?: number): number {
  if (!page || !Number.isFinite(page)) return 1
  return Math.min(OFFSET_MAX_PAGE, Math.max(1, Math.trunc(page)))
}

function clampPageSize(pageSize?: number): number {
  if (!pageSize || !Number.isFinite(pageSize)) {
    return DEFAULT_SEARCH_COURSES_PAGE_SIZE
  }
  return Math.min(MAX_PAGE_SIZE, Math.max(1, Math.trunc(pageSize)))
}

function buildOffsetPagination(
  page: number,
  pageSize: number,
  rawTotal: number
): { total: number; totalPages: number; hasMore: boolean } {
  const total = Math.min(rawTotal, SEARCH_COUNT_CAP)
  const totalPages = Math.min(
    OFFSET_MAX_PAGE,
    Math.max(1, Math.ceil(total / pageSize))
  )
  const hasMore = page < OFFSET_MAX_PAGE && page * pageSize < total
  return { total, totalPages, hasMore }
}

export type CourseFilters = {
  q?: string
  universityId?: string
  departmentId?: string
  sort?: CourseSort | string
  page?: number
  pageSize?: number
}

export function createAcademic(deps: { db: Db }) {
  const { db } = deps

  async function listUniversities() {
    const rows = await db
      .select({
        id: university.id,
        name: university.name,
      })
      .from(university)
      .orderBy(university.name)

    return ok(rows)
  }

  async function listDepartments(universityId?: string) {
    const query = db
      .select({
        id: department.id,
        name: department.name,
        universityId: department.universityId,
      })
      .from(department)
      .orderBy(department.name)

    const rows = universityId
      ? await query.where(eq(department.universityId, universityId))
      : await query

    return ok(rows)
  }

  async function countCourses(whereClause: SQL | undefined): Promise<number> {
    const res = await db.execute<{ count: number }>(
      sql`SELECT COUNT(*)::int AS count FROM (
        SELECT 1 FROM ${course}
        WHERE ${whereClause ?? sql`TRUE`}
        LIMIT ${SEARCH_COUNT_CAP}
      ) AS capped_courses`
    )
    return extractCappedCount(res)
  }

  async function listCourses(
    filters: CourseFilters = {}
  ): Promise<AcademicResult<OffsetPage<CourseSummary>>> {
    const trimmedQuery = filters.q?.trim() ?? ""
    const safePage = clampPage(filters.page)
    const safePageSize = clampPageSize(filters.pageSize)
    const requestedSort = filters.sort
    const sort: CourseSort =
      requestedSort === "code-asc" ||
      requestedSort === "materials-desc" ||
      requestedSort === "qa-desc" ||
      requestedSort === "relevance"
        ? requestedSort
        : trimmedQuery
          ? "relevance"
          : "code-asc"

    const filterConditions: SQL[] = []
    if (filters.universityId) {
      filterConditions.push(eq(course.universityId, filters.universityId))
    }
    if (filters.departmentId) {
      filterConditions.push(eq(course.departmentId, filters.departmentId))
    }

    const { lowerQuery, prefixPattern, containsPattern } =
      buildLikePatterns(trimmedQuery)

    let queryCondition: SQL | undefined
    let rawTotal: number | null = null
    if (trimmedQuery) {
      queryCondition = courseFtsCondition(trimmedQuery, prefixPattern)
      rawTotal = await countCourses(and(queryCondition, ...filterConditions))
      if (rawTotal === 0 && trimmedQuery.length >= SEARCH_TRIGRAM_MIN_LENGTH) {
        const fuzzyCondition = courseFuzzyCondition(
          trimmedQuery,
          containsPattern
        )
        const fuzzyTotal = await countCourses(
          and(fuzzyCondition, ...filterConditions)
        )
        if (fuzzyTotal > 0) {
          queryCondition = fuzzyCondition
          rawTotal = fuzzyTotal
        }
      }
    }

    const conditions: SQL[] = []
    if (queryCondition) conditions.push(queryCondition)
    conditions.push(...filterConditions)

    const useRelevance = Boolean(trimmedQuery) && sort === "relevance"

    const orderBy = useRelevance
      ? [
          desc(codeRankSql(lowerQuery, prefixPattern)),
          desc(
            sql`ts_rank(${course}.search_vector, websearch_to_tsquery('english', ${trimmedQuery}), 1)`
          ),
          desc(
            sql`GREATEST(similarity(${course.code}, ${trimmedQuery}), similarity(${course.name}, ${trimmedQuery}))`
          ),
          asc(course.code),
          asc(course.id),
        ]
      : sort === "materials-desc"
        ? [desc(materialsCountSql), asc(course.code), asc(course.id)]
        : sort === "qa-desc"
          ? [desc(questionsCountSql), asc(course.code), asc(course.id)]
          : [asc(course.code), asc(course.id)]

    const rawCourses = await courseWithCounts(db)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(...orderBy)
      .limit(safePageSize)
      .offset((safePage - 1) * safePageSize)

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined
    const total = rawTotal ?? (await countCourses(whereClause))
    const pagination = buildOffsetPagination(safePage, safePageSize, total)

    return ok({
      items: rawCourses.map(formatCourseSummary),
      page: safePage,
      pageSize: safePageSize,
      total: pagination.total,
      totalPages: pagination.totalPages,
      hasMore: pagination.hasMore,
    })
  }

  async function getCourseDetails(
    id: string
  ): Promise<AcademicResult<CourseDetailsData>> {
    const [courseData] = await courseWithCounts(db)
      .where(eq(course.id, id))
      .limit(1)

    if (!courseData) {
      return err("not_found", "Course not found")
    }

    return ok(formatCourseSummary(courseData))
  }

  return {
    listUniversities,
    listDepartments,
    listCourses,
    getCourseDetails,
  }
}

export type Academic = ReturnType<typeof createAcademic>
