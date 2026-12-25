import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  DEFAULT_SEARCH_COURSES_PAGE_SIZE,
  DEFAULT_SEARCH_MATERIALS_PAGE_SIZE,
  DEFAULT_SEARCH_QUESTIONS_PAGE_SIZE,
  DELETED_USER_NAME,
  MAX_PAGE_SIZE,
  OFFSET_MAX_PAGE,
  SEARCH_ALL_PREVIEW_LIMIT,
  SEARCH_COUNT_CAP,
  SEARCH_TRIGRAM_MIN_LENGTH,
  SEARCH_TRIGRAM_THRESHOLD,
  type OffsetPagination,
  type SearchCounts,
  type SearchMatchMode,
  type SearchSort,
  type SearchType,
} from "@gibiverse/shared/types"
import { course, university } from "../../db/schema/academic.js"
import { user as studentTable } from "../../db/schema/auth.js"
import { question } from "../../db/schema/question.js"
import { courseMaterial } from "../../db/schema/course-material.js"
import { questionAttachmentCountSql } from "../qa/attachments.js"
import {
  courseWithCounts,
  formatCourseSummary,
  materialsCountSql,
  questionsCountSql,
} from "../academic/index.js"
import { ok, type Db, type Result, type DomainError } from "../../lib/result.js"

export type { DomainError as SearchError }
export type SearchResult<T> = Result<T>

export type SearchMaterialsInput = {
  query: string
  universityId?: string
  departmentId?: string
  courseId?: string
  courseMaterialType?: string
  sort?: SearchSort
  type?: SearchType
  page?: number
  pageSize?: number
  mode?: SearchMatchMode
  preResolvedCourseIds?: string[]
}

export type SearchQuestionsInput = {
  query: string
  universityId?: string
  departmentId?: string
  courseId?: string
  unanswered?: boolean
  sort?: SearchSort
  type?: SearchType
  page?: number
  pageSize?: number
  mode?: SearchMatchMode
  preResolvedCourseIds?: string[]
}

export type SearchCoursesInput = {
  query: string
  universityId?: string
  departmentId?: string
  courseId?: string
  sort?: SearchSort
  type?: SearchType
  page?: number
  pageSize?: number
  mode?: SearchMatchMode
}

export type SearchAllInput = {
  query: string
  type: SearchType
  universityId?: string
  departmentId?: string
  courseId?: string
  courseMaterialType?: string
  unanswered?: boolean
  sort?: SearchSort
  page?: number
  pageSize?: number
}

function escapeLike(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("%", "\\%")
    .replaceAll("_", "\\_")
}

function clampPage(page?: number): number {
  if (!page || !Number.isFinite(page)) return 1
  return Math.min(OFFSET_MAX_PAGE, Math.max(1, Math.trunc(page)))
}

function clampPageSize(pageSize: number | undefined, fallback: number): number {
  if (!pageSize || !Number.isFinite(pageSize)) return fallback
  return Math.min(MAX_PAGE_SIZE, Math.max(1, Math.trunc(pageSize)))
}

function buildPagination(
  page: number,
  pageSize: number,
  rawTotal: number
): OffsetPagination {
  const isTotalCapped = rawTotal >= SEARCH_COUNT_CAP
  const total = Math.min(rawTotal, SEARCH_COUNT_CAP)
  const displayTotal = isTotalCapped ? SEARCH_COUNT_CAP - 1 : total
  const computedPages = Math.max(1, Math.ceil(displayTotal / pageSize))
  const totalPages = Math.min(OFFSET_MAX_PAGE, computedPages)
  const hasMore = page < OFFSET_MAX_PAGE && page * pageSize < total
  return {
    page,
    pageSize,
    total,
    totalPages,
    hasMore,
    isTotalCapped,
  }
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

function materialFtsCondition(trimmedQuery: string, courseIds: string[]): SQL {
  const fts = sql`${courseMaterial}.search_vector @@ websearch_to_tsquery('english', ${trimmedQuery})`
  if (courseIds.length === 0) return fts
  return or(fts, inArray(courseMaterial.courseId, courseIds))!
}

function materialFuzzyCondition(
  trimmedQuery: string,
  containsPattern: string,
  courseIds: string[]
): SQL {
  const trigram = or(
    sql`similarity(${courseMaterial.title}, ${trimmedQuery}) >= ${SEARCH_TRIGRAM_THRESHOLD}`,
    ilike(courseMaterial.title, containsPattern)
  )!
  if (courseIds.length === 0) return trigram
  return or(trigram, inArray(courseMaterial.courseId, courseIds))!
}

function questionFtsCondition(trimmedQuery: string, courseIds: string[]): SQL {
  const fts = sql`${question}.search_vector @@ websearch_to_tsquery('english', ${trimmedQuery})`
  if (courseIds.length === 0) return fts
  return or(fts, inArray(question.courseId, courseIds))!
}

function questionFuzzyCondition(
  trimmedQuery: string,
  containsPattern: string,
  courseIds: string[]
): SQL {
  // Never run trigram or ILIKE against question.body (up to 20,000 chars).
  const trigram = or(
    sql`similarity(${question.title}, ${trimmedQuery}) >= ${SEARCH_TRIGRAM_THRESHOLD}`,
    ilike(question.title, containsPattern)
  )!
  if (courseIds.length === 0) return trigram
  return or(trigram, inArray(question.courseId, courseIds))!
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

export function createSearch(deps: { db: Db }) {
  const { db } = deps

  async function resolveFtsCourseIds(trimmedQuery: string): Promise<string[]> {
    const { prefixPattern } = buildLikePatterns(trimmedQuery)
    const rows = await db
      .select({ id: course.id })
      .from(course)
      .where(courseFtsCondition(trimmedQuery, prefixPattern))
    return rows.map((r) => r.id)
  }

  async function resolveFuzzyCourseIds(
    trimmedQuery: string
  ): Promise<string[]> {
    const { containsPattern } = buildLikePatterns(trimmedQuery)
    const rows = await db
      .select({ id: course.id })
      .from(course)
      .where(courseFuzzyCondition(trimmedQuery, containsPattern))
    return rows.map((r) => r.id)
  }

  async function countMaterials(whereClause: SQL): Promise<number> {
    const res = await db.execute<{ count: number }>(
      sql`SELECT COUNT(*)::int AS count FROM (
        SELECT 1 FROM ${courseMaterial}
        INNER JOIN ${course} ON ${courseMaterial.courseId} = ${course.id}
        WHERE ${whereClause}
        LIMIT ${SEARCH_COUNT_CAP}
      ) AS capped_materials`
    )
    return extractCappedCount(res)
  }

  async function countQuestions(whereClause: SQL): Promise<number> {
    const res = await db.execute<{ count: number }>(
      sql`SELECT COUNT(*)::int AS count FROM (
        SELECT 1 FROM ${question}
        INNER JOIN ${course} ON ${question.courseId} = ${course.id}
        WHERE ${whereClause}
        LIMIT ${SEARCH_COUNT_CAP}
      ) AS capped_questions`
    )
    return extractCappedCount(res)
  }

  async function countCourses(whereClause: SQL): Promise<number> {
    const res = await db.execute<{ count: number }>(
      sql`SELECT COUNT(*)::int AS count FROM (
        SELECT 1 FROM ${course}
        WHERE ${whereClause}
        LIMIT ${SEARCH_COUNT_CAP}
      ) AS capped_courses`
    )
    return extractCappedCount(res)
  }

  async function searchMaterials(input: SearchMaterialsInput) {
    const {
      query,
      universityId,
      departmentId,
      courseId,
      courseMaterialType,
      sort = "relevance",
      type,
      page,
      pageSize,
      mode = "fts",
      preResolvedCourseIds,
    } = input

    const trimmedQuery = query.trim()
    if (!trimmedQuery) return ok([])

    const { lowerQuery, prefixPattern, containsPattern } =
      buildLikePatterns(trimmedQuery)
    const matchedCourseIds =
      preResolvedCourseIds ??
      (mode === "fuzzy"
        ? await resolveFuzzyCourseIds(trimmedQuery)
        : await resolveFtsCourseIds(trimmedQuery))

    const baseCondition =
      mode === "fuzzy"
        ? materialFuzzyCondition(
            trimmedQuery,
            containsPattern,
            matchedCourseIds
          )
        : materialFtsCondition(trimmedQuery, matchedCourseIds)

    const conditions: SQL[] = [baseCondition]
    if (type === "course-materials") {
      if (courseMaterialType) {
        conditions.push(
          eq(courseMaterial.courseMaterialType, courseMaterialType)
        )
      }
      if (universityId) {
        conditions.push(eq(course.universityId, universityId))
      }
      if (departmentId) {
        conditions.push(eq(course.departmentId, departmentId))
      }
      if (courseId) {
        conditions.push(eq(courseMaterial.courseId, courseId))
      }
    }

    const orderBy =
      sort === "oldest"
        ? [asc(courseMaterial.createdAt), asc(courseMaterial.id)]
        : sort === "newest"
          ? [desc(courseMaterial.createdAt), desc(courseMaterial.id)]
          : [
              desc(codeRankSql(lowerQuery, prefixPattern)),
              desc(
                sql`ts_rank(${courseMaterial}.search_vector, websearch_to_tsquery('english', ${trimmedQuery}), 1)`
              ),
              desc(sql`similarity(${courseMaterial.title}, ${trimmedQuery})`),
              desc(courseMaterial.createdAt),
              desc(courseMaterial.id),
            ]

    const safePage = clampPage(page)
    const safePageSize = clampPageSize(
      pageSize,
      type === "all"
        ? SEARCH_ALL_PREVIEW_LIMIT
        : DEFAULT_SEARCH_MATERIALS_PAGE_SIZE
    )

    const rows = await db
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
      .where(and(...conditions))
      .orderBy(...orderBy)
      .limit(safePageSize)
      .offset((safePage - 1) * safePageSize)

    return ok(rows)
  }

  async function searchQuestions(input: SearchQuestionsInput) {
    const {
      query,
      universityId,
      departmentId,
      courseId,
      unanswered,
      sort = "relevance",
      type,
      page,
      pageSize,
      mode = "fts",
      preResolvedCourseIds,
    } = input

    const trimmedQuery = query.trim()
    if (!trimmedQuery) return ok([])

    const { lowerQuery, prefixPattern, containsPattern } =
      buildLikePatterns(trimmedQuery)
    const matchedCourseIds =
      preResolvedCourseIds ??
      (mode === "fuzzy"
        ? await resolveFuzzyCourseIds(trimmedQuery)
        : await resolveFtsCourseIds(trimmedQuery))

    const baseCondition =
      mode === "fuzzy"
        ? questionFuzzyCondition(
            trimmedQuery,
            containsPattern,
            matchedCourseIds
          )
        : questionFtsCondition(trimmedQuery, matchedCourseIds)

    const conditions: SQL[] = [baseCondition]
    if (type === "questions") {
      if (universityId) {
        conditions.push(eq(course.universityId, universityId))
      }
      if (departmentId) {
        conditions.push(eq(course.departmentId, departmentId))
      }
      if (courseId) {
        conditions.push(eq(question.courseId, courseId))
      }
      if (unanswered === true) {
        conditions.push(eq(question.answerCount, 0))
      }
    }

    const orderBy =
      sort === "oldest"
        ? [asc(question.createdAt), asc(question.id)]
        : sort === "newest"
          ? [desc(question.createdAt), desc(question.id)]
          : [
              desc(codeRankSql(lowerQuery, prefixPattern)),
              desc(
                sql`ts_rank(${question}.search_vector, websearch_to_tsquery('english', ${trimmedQuery}), 1)`
              ),
              desc(sql`similarity(${question.title}, ${trimmedQuery})`),
              desc(question.createdAt),
              desc(question.id),
            ]

    const safePage = clampPage(page)
    const safePageSize = clampPageSize(
      pageSize,
      type === "all"
        ? SEARCH_ALL_PREVIEW_LIMIT
        : DEFAULT_SEARCH_QUESTIONS_PAGE_SIZE
    )

    const rows = await db
      .select({
        id: question.id,
        title: question.title,
        body: question.body,
        createdAt: question.createdAt,
        courseId: question.courseId,
        courseCode: course.code,
        courseName: course.name,
        universityId: course.universityId,
        universityName: university.name,
        studentId: question.userId,
        studentName: sql<string>`COALESCE(${studentTable.name}, ${DELETED_USER_NAME})`,
        answerCount: question.answerCount,
        attachmentCount: questionAttachmentCountSql,
      })
      .from(question)
      .innerJoin(course, eq(question.courseId, course.id))
      .innerJoin(university, eq(course.universityId, university.id))
      .leftJoin(studentTable, eq(question.userId, studentTable.id))
      .where(and(...conditions))
      .orderBy(...orderBy)
      .limit(safePageSize)
      .offset((safePage - 1) * safePageSize)

    return ok(rows)
  }

  async function searchCourses(input: SearchCoursesInput) {
    const {
      query,
      universityId,
      departmentId,
      courseId,
      sort = "relevance",
      type,
      page,
      pageSize,
      mode = "fts",
    } = input

    const trimmedQuery = query.trim()
    if (!trimmedQuery) return ok([])

    const { lowerQuery, prefixPattern, containsPattern } =
      buildLikePatterns(trimmedQuery)

    const baseCondition =
      mode === "fuzzy"
        ? courseFuzzyCondition(trimmedQuery, containsPattern)
        : courseFtsCondition(trimmedQuery, prefixPattern)

    const conditions: SQL[] = [baseCondition]
    if (type === "courses") {
      if (universityId) {
        conditions.push(eq(course.universityId, universityId))
      }
      if (departmentId) {
        conditions.push(eq(course.departmentId, departmentId))
      }
      if (courseId) {
        conditions.push(eq(course.id, courseId))
      }
    }

    const orderBy =
      sort === "materials-desc"
        ? [desc(materialsCountSql), asc(course.code), asc(course.id)]
        : sort === "qa-desc"
          ? [desc(questionsCountSql), asc(course.code), asc(course.id)]
          : sort === "code-asc"
            ? [asc(course.code), asc(course.id)]
            : [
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

    const safePage = clampPage(page)
    const safePageSize = clampPageSize(
      pageSize,
      type === "all"
        ? SEARCH_ALL_PREVIEW_LIMIT
        : DEFAULT_SEARCH_COURSES_PAGE_SIZE
    )

    const rawCourses = await courseWithCounts(db)
      .where(and(...conditions))
      .orderBy(...orderBy)
      .limit(safePageSize)
      .offset((safePage - 1) * safePageSize)

    const formatted = rawCourses.map(formatCourseSummary)
    return ok(formatted)
  }

  async function searchAll(input: SearchAllInput) {
    const {
      query,
      type,
      universityId,
      departmentId,
      courseId,
      courseMaterialType,
      unanswered,
      sort,
      page: rawPage,
      pageSize: rawPageSize,
    } = input

    const trimmedQuery = query.trim()
    const safePage = clampPage(rawPage)
    const effectiveSort: SearchSort = sort ?? "relevance"

    if (!trimmedQuery) {
      return ok({
        query: "",
        type,
        matchMode: "fts" as SearchMatchMode,
        counts: {
          all: 0,
          courseMaterials: 0,
          questions: 0,
          courses: 0,
        } as SearchCounts | null,
        pagination: null as OffsetPagination | null,
        courseMaterials: [],
        questions: [],
        courses: [],
      })
    }

    const canFuzzyFallback = trimmedQuery.length >= SEARCH_TRIGRAM_MIN_LENGTH
    const { prefixPattern, containsPattern } = buildLikePatterns(trimmedQuery)
    const ftsCourseIds = await resolveFtsCourseIds(trimmedQuery)

    const ftsMaterialBase = materialFtsCondition(trimmedQuery, ftsCourseIds)
    const ftsQuestionBase = questionFtsCondition(trimmedQuery, ftsCourseIds)
    const ftsCourseBase = courseFtsCondition(trimmedQuery, prefixPattern)

    let materialMode: SearchMatchMode = "fts"
    let questionMode: SearchMatchMode = "fts"
    let courseMode: SearchMatchMode = "fts"
    let fuzzyCourseIds: string[] | null = null

    const getFuzzyCourseIds = async () => {
      if (fuzzyCourseIds === null) {
        fuzzyCourseIds = await resolveFuzzyCourseIds(trimmedQuery)
      }
      return fuzzyCourseIds
    }

    let counts: SearchCounts | null = null

    if (safePage === 1 || type === "all") {
      const [ftsMatCount, ftsQCount, ftsCrsCount] = await Promise.all([
        countMaterials(ftsMaterialBase),
        countQuestions(ftsQuestionBase),
        countCourses(ftsCourseBase),
      ])

      let totalMaterials = ftsMatCount
      let totalQuestions = ftsQCount
      let totalCourses = ftsCrsCount

      const ftsTotal = ftsMatCount + ftsQCount + ftsCrsCount
      if (canFuzzyFallback) {
        const shouldFuzzyMaterials =
          type === "all" ? ftsTotal === 0 : ftsMatCount === 0
        const shouldFuzzyQuestions =
          type === "all" ? ftsTotal === 0 : ftsQCount === 0
        const shouldFuzzyCourses =
          type === "all" ? ftsTotal === 0 : ftsCrsCount === 0

        if (
          shouldFuzzyMaterials ||
          shouldFuzzyQuestions ||
          shouldFuzzyCourses
        ) {
          const fzIds =
            shouldFuzzyMaterials || shouldFuzzyQuestions
              ? await getFuzzyCourseIds()
              : []

          const [fzMatCount, fzQCount, fzCrsCount] = await Promise.all([
            shouldFuzzyMaterials
              ? countMaterials(
                  materialFuzzyCondition(trimmedQuery, containsPattern, fzIds)
                )
              : Promise.resolve(0),
            shouldFuzzyQuestions
              ? countQuestions(
                  questionFuzzyCondition(trimmedQuery, containsPattern, fzIds)
                )
              : Promise.resolve(0),
            shouldFuzzyCourses
              ? countCourses(
                  courseFuzzyCondition(trimmedQuery, containsPattern)
                )
              : Promise.resolve(0),
          ])

          if (shouldFuzzyMaterials && fzMatCount > 0) {
            totalMaterials = fzMatCount
            materialMode = "fuzzy"
          }
          if (shouldFuzzyQuestions && fzQCount > 0) {
            totalQuestions = fzQCount
            questionMode = "fuzzy"
          }
          if (shouldFuzzyCourses && fzCrsCount > 0) {
            totalCourses = fzCrsCount
            courseMode = "fuzzy"
          }
        }
      }

      counts = {
        all: totalMaterials + totalQuestions + totalCourses,
        courseMaterials: totalMaterials,
        questions: totalQuestions,
        courses: totalCourses,
      }
    } else if (canFuzzyFallback) {
      // On page > 1, skip cross-tab counts; only check if the active tab needs fuzzy mode.
      if (type === "course-materials") {
        const ftsCount = await countMaterials(ftsMaterialBase)
        if (ftsCount === 0) materialMode = "fuzzy"
      } else if (type === "questions") {
        const ftsCount = await countQuestions(ftsQuestionBase)
        if (ftsCount === 0) questionMode = "fuzzy"
      } else if (type === "courses") {
        const ftsCount = await countCourses(ftsCourseBase)
        if (ftsCount === 0) courseMode = "fuzzy"
      }
    }

    type OkData<T> =
      Extract<T, { ok: true }> extends { data: infer D } ? D : never

    let returnedMaterials: OkData<Awaited<ReturnType<typeof searchMaterials>>> =
      []
    let returnedQuestions: OkData<Awaited<ReturnType<typeof searchQuestions>>> =
      []
    let returnedCourses: OkData<Awaited<ReturnType<typeof searchCourses>>> = []
    let pagination: OffsetPagination | null = null

    if (type === "all") {
      const [matRes, qRes, crsRes] = await Promise.all([
        searchMaterials({
          query: trimmedQuery,
          sort: effectiveSort,
          type: "all",
          page: 1,
          pageSize: SEARCH_ALL_PREVIEW_LIMIT,
          mode: materialMode,
          preResolvedCourseIds:
            materialMode === "fuzzy" ? await getFuzzyCourseIds() : ftsCourseIds,
        }),
        searchQuestions({
          query: trimmedQuery,
          sort: effectiveSort,
          type: "all",
          page: 1,
          pageSize: SEARCH_ALL_PREVIEW_LIMIT,
          mode: questionMode,
          preResolvedCourseIds:
            questionMode === "fuzzy" ? await getFuzzyCourseIds() : ftsCourseIds,
        }),
        searchCourses({
          query: trimmedQuery,
          sort: effectiveSort,
          type: "all",
          page: 1,
          pageSize: SEARCH_ALL_PREVIEW_LIMIT,
          mode: courseMode,
        }),
      ])

      if (!matRes.ok) return matRes
      if (!qRes.ok) return qRes
      if (!crsRes.ok) return crsRes

      returnedMaterials = matRes.data
      returnedQuestions = qRes.data
      returnedCourses = crsRes.data
    } else if (type === "course-materials") {
      const pageSize = clampPageSize(
        rawPageSize,
        DEFAULT_SEARCH_MATERIALS_PAGE_SIZE
      )
      const courseIdsForMode =
        materialMode === "fuzzy" ? await getFuzzyCourseIds() : ftsCourseIds
      const baseCond =
        materialMode === "fuzzy"
          ? materialFuzzyCondition(
              trimmedQuery,
              containsPattern,
              courseIdsForMode
            )
          : ftsMaterialBase
      const filterConds: SQL[] = [baseCond]
      if (courseMaterialType) {
        filterConds.push(
          eq(courseMaterial.courseMaterialType, courseMaterialType)
        )
      }
      if (universityId) filterConds.push(eq(course.universityId, universityId))
      if (departmentId) filterConds.push(eq(course.departmentId, departmentId))
      if (courseId) filterConds.push(eq(courseMaterial.courseId, courseId))

      const [res, total] = await Promise.all([
        searchMaterials({
          query: trimmedQuery,
          universityId,
          departmentId,
          courseId,
          courseMaterialType,
          sort: effectiveSort,
          type,
          page: safePage,
          pageSize,
          mode: materialMode,
          preResolvedCourseIds: courseIdsForMode,
        }),
        countMaterials(and(...filterConds)!),
      ])
      if (!res.ok) return res
      returnedMaterials = res.data
      pagination = buildPagination(safePage, pageSize, total)
    } else if (type === "questions") {
      const pageSize = clampPageSize(
        rawPageSize,
        DEFAULT_SEARCH_QUESTIONS_PAGE_SIZE
      )
      const courseIdsForMode =
        questionMode === "fuzzy" ? await getFuzzyCourseIds() : ftsCourseIds
      const baseCond =
        questionMode === "fuzzy"
          ? questionFuzzyCondition(
              trimmedQuery,
              containsPattern,
              courseIdsForMode
            )
          : ftsQuestionBase
      const filterConds: SQL[] = [baseCond]
      if (universityId) filterConds.push(eq(course.universityId, universityId))
      if (departmentId) filterConds.push(eq(course.departmentId, departmentId))
      if (courseId) filterConds.push(eq(question.courseId, courseId))
      if (unanswered === true) filterConds.push(eq(question.answerCount, 0))

      const [res, total] = await Promise.all([
        searchQuestions({
          query: trimmedQuery,
          universityId,
          departmentId,
          courseId,
          unanswered,
          sort: effectiveSort,
          type,
          page: safePage,
          pageSize,
          mode: questionMode,
          preResolvedCourseIds: courseIdsForMode,
        }),
        countQuestions(and(...filterConds)!),
      ])
      if (!res.ok) return res
      returnedQuestions = res.data
      pagination = buildPagination(safePage, pageSize, total)
    } else if (type === "courses") {
      const pageSize = clampPageSize(
        rawPageSize,
        DEFAULT_SEARCH_COURSES_PAGE_SIZE
      )
      const baseCond =
        courseMode === "fuzzy"
          ? courseFuzzyCondition(trimmedQuery, containsPattern)
          : ftsCourseBase
      const filterConds: SQL[] = [baseCond]
      if (universityId) filterConds.push(eq(course.universityId, universityId))
      if (departmentId) filterConds.push(eq(course.departmentId, departmentId))
      if (courseId) filterConds.push(eq(course.id, courseId))

      const [res, total] = await Promise.all([
        searchCourses({
          query: trimmedQuery,
          universityId,
          departmentId,
          courseId,
          sort: effectiveSort,
          type,
          page: safePage,
          pageSize,
          mode: courseMode,
        }),
        countCourses(and(...filterConds)!),
      ])
      if (!res.ok) return res
      returnedCourses = res.data
      pagination = buildPagination(safePage, pageSize, total)
    }

    const matchMode: SearchMatchMode =
      type === "course-materials"
        ? materialMode
        : type === "questions"
          ? questionMode
          : type === "courses"
            ? courseMode
            : materialMode === "fuzzy" ||
                questionMode === "fuzzy" ||
                courseMode === "fuzzy"
              ? "fuzzy"
              : "fts"

    return ok({
      query: trimmedQuery,
      type,
      matchMode,
      counts,
      pagination,
      courseMaterials: returnedMaterials,
      questions: returnedQuestions,
      courses: returnedCourses,
    })
  }

  return {
    searchMaterials,
    searchQuestions,
    searchCourses,
    searchAll,
  }
}

export type Search = ReturnType<typeof createSearch>
