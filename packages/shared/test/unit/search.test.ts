import { describe, expect, it } from "vitest"
import {
  searchTypeSchema,
  searchQuerySchema,
} from "../../src/validation/search.js"
import {
  SEARCH_TYPES,
  SEARCH_SORT_OPTIONS,
  SEARCH_QUERY_MAX_LENGTH,
  OFFSET_MAX_PAGE,
  MAX_PAGE_SIZE,
} from "../../src/types/search.js"

describe("SEARCH_TYPES and searchTypeSchema", () => {
  it("contains expected domain search categories", () => {
    expect(SEARCH_TYPES).toEqual([
      "all",
      "course-materials",
      "questions",
      "courses",
    ])
  })

  it("validates valid search types and rejects invalid strings", () => {
    for (const type of SEARCH_TYPES) {
      expect(searchTypeSchema.safeParse(type).success).toBe(true)
    }

    const invalid = searchTypeSchema.safeParse("invalid")
    expect(invalid.success).toBe(false)
    if (!invalid.success) {
      expect(invalid.error.issues[0]?.message ?? "").toMatch(
        /Invalid search type/
      )
    }
    expect(searchTypeSchema.safeParse("").success).toBe(false)
    expect(searchTypeSchema.safeParse("   ").success).toBe(false)
  })
})

describe("searchQuerySchema", () => {
  it("defaults empty and whitespace-only query params", () => {
    const defaultParsed = searchQuerySchema.safeParse({})
    expect(defaultParsed.success).toBe(true)
    if (defaultParsed.success) {
      expect(defaultParsed.data).toEqual({
        q: "",
        type: "all",
        page: 1,
      })
    }

    const whitespaceParsed = searchQuerySchema.safeParse({
      q: "   \t  ",
      type: "   ",
    })
    expect(whitespaceParsed.success).toBe(true)
    if (whitespaceParsed.success) {
      expect(whitespaceParsed.data).toEqual({
        q: "",
        type: "all",
        page: 1,
      })
    }
  })

  it("preserves valid params, trims q, and handles special characters", () => {
    const validParsed = searchQuerySchema.safeParse({
      q: "quantum",
      type: "course-materials",
    })
    expect(validParsed.success).toBe(true)
    if (validParsed.success) {
      expect(validParsed.data).toEqual({
        q: "quantum",
        type: "course-materials",
        page: 1,
      })
    }

    const trimmedSpecial = searchQuerySchema.safeParse({
      q: "  C++ & Data Structures (CS-201) #exam?  ",
      type: "questions",
    })
    expect(trimmedSpecial.success).toBe(true)
    if (trimmedSpecial.success) {
      expect(trimmedSpecial.data).toEqual({
        q: "C++ & Data Structures (CS-201) #exam?",
        type: "questions",
        page: 1,
      })
    }
  })

  it("accepts valid tab filters, kebab-case sorts, and rejects invalid enum filters", () => {
    expect(SEARCH_SORT_OPTIONS).toEqual([
      "relevance",
      "newest",
      "oldest",
      "code-asc",
      "materials-desc",
      "qa-desc",
    ])

    const courseFilterParsed = searchQuerySchema.safeParse({
      q: "cs",
      type: "courses",
      universityId: "u1",
      departmentId: "d1",
      sort: "qa-desc",
      page: "2",
      pageSize: "20",
    })
    expect(courseFilterParsed.success).toBe(true)
    if (courseFilterParsed.success) {
      expect(courseFilterParsed.data.page).toBe(2)
      expect(courseFilterParsed.data.pageSize).toBe(20)
    }

    const unansweredParsed = searchQuerySchema.safeParse({
      q: "cs",
      type: "questions",
      unanswered: "true",
      sort: "relevance",
    })
    expect(unansweredParsed.success).toBe(true)
    if (unansweredParsed.success) {
      expect(unansweredParsed.data.unanswered).toBe(true)
    }

    expect(
      searchQuerySchema.safeParse({ q: "test", type: "invalid" }).success
    ).toBe(false)
    expect(
      searchQuerySchema.safeParse({ q: "cs", type: "courses", sort: "bogus" })
        .success
    ).toBe(false)
    expect(
      searchQuerySchema.safeParse({
        q: "cs",
        type: "questions",
        sort: "unanswered",
      }).success
    ).toBe(false)
  })

  it("enforces query length cap and bounded offset pagination limits", () => {
    expect(
      searchQuerySchema.safeParse({ q: "a".repeat(SEARCH_QUERY_MAX_LENGTH) })
        .success
    ).toBe(true)
    expect(
      searchQuerySchema.safeParse({
        q: "a".repeat(SEARCH_QUERY_MAX_LENGTH + 1),
      }).success
    ).toBe(false)

    expect(searchQuerySchema.safeParse({ page: OFFSET_MAX_PAGE }).success).toBe(
      true
    )
    expect(
      searchQuerySchema.safeParse({ page: OFFSET_MAX_PAGE + 1 }).success
    ).toBe(false)
    expect(searchQuerySchema.safeParse({ page: 0 }).success).toBe(false)

    expect(
      searchQuerySchema.safeParse({ pageSize: MAX_PAGE_SIZE }).success
    ).toBe(true)
    expect(
      searchQuerySchema.safeParse({ pageSize: MAX_PAGE_SIZE + 1 }).success
    ).toBe(false)
  })
})
