import { describe, expect, it } from "vitest"
import {
  searchTypeSchema,
  searchQuerySchema,
} from "../../src/validation/search.js"
import { SEARCH_TYPES } from "../../src/types/search.js"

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
      })
    }
  })

  it("accepts valid tab filters and rejects invalid enum filters", () => {
    const courseFilterParsed = searchQuerySchema.safeParse({
      q: "cs",
      type: "courses",
      universityId: "u1",
      departmentId: "d1",
      sort: "qa-desc",
    })
    expect(courseFilterParsed.success).toBe(true)

    expect(
      searchQuerySchema.safeParse({ q: "test", type: "invalid" }).success
    ).toBe(false)
    expect(
      searchQuerySchema.safeParse({ q: "cs", type: "courses", sort: "bogus" })
        .success
    ).toBe(false)
  })
})
