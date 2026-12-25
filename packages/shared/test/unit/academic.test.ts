import { describe, expect, it } from "vitest"
import {
  departmentQuerySchema,
  courseQuerySchema,
} from "../../src/validation/academic.js"

describe("departmentQuerySchema", () => {
  it("normalizes missing and whitespace-only universityId to undefined", () => {
    const empty = departmentQuerySchema.safeParse({})
    expect(empty.success).toBe(true)
    if (empty.success) {
      expect(empty.data.universityId).toBeUndefined()
    }

    const emptyString = departmentQuerySchema.safeParse({ universityId: "" })
    expect(emptyString.success).toBe(true)
    if (emptyString.success) {
      expect(emptyString.data.universityId).toBeUndefined()
    }

    const blank = departmentQuerySchema.safeParse({ universityId: "   \t\n  " })
    expect(blank.success).toBe(true)
    if (blank.success) {
      expect(blank.data.universityId).toBeUndefined()
    }
  })

  it("trims valid universityId and rejects non-strings", () => {
    const valid = departmentQuerySchema.safeParse({ universityId: " uni-1 " })
    expect(valid.success).toBe(true)
    if (valid.success) {
      expect(valid.data.universityId).toBe("uni-1")
    }

    expect(departmentQuerySchema.safeParse({ universityId: 123 }).success).toBe(
      false
    )
    expect(
      departmentQuerySchema.safeParse({ universityId: null }).success
    ).toBe(false)
  })
})

describe("courseQuerySchema", () => {
  it("normalizes optional universityId and departmentId", () => {
    const empty = courseQuerySchema.safeParse({})
    expect(empty.success).toBe(true)
    if (empty.success) {
      expect(empty.data).toEqual({
        q: "",
        universityId: undefined,
        departmentId: undefined,
        sort: undefined,
        page: 1,
        pageSize: undefined,
      })
    }

    const valid = courseQuerySchema.safeParse({
      q: "  CS201  ",
      universityId: " uni-1 ",
      departmentId: "",
      sort: "materials-desc",
      page: "2",
      pageSize: "20",
    })
    expect(valid.success).toBe(true)
    if (valid.success) {
      expect(valid.data).toEqual({
        q: "CS201",
        universityId: "uni-1",
        departmentId: undefined,
        sort: "materials-desc",
        page: 2,
        pageSize: 20,
      })
    }

    const whitespaceOnly = courseQuerySchema.safeParse({
      universityId: "   ",
      departmentId: "\t ",
    })
    expect(whitespaceOnly.success).toBe(true)
    if (whitespaceOnly.success) {
      expect(whitespaceOnly.data).toEqual({
        q: "",
        universityId: undefined,
        departmentId: undefined,
        sort: undefined,
        page: 1,
        pageSize: undefined,
      })
    }
  })

  it("accepts course sorts including relevance and bounds page/pageSize", () => {
    for (const sort of ["relevance", "code-asc", "materials-desc", "qa-desc"]) {
      expect(courseQuerySchema.safeParse({ sort }).success).toBe(true)
    }
    expect(courseQuerySchema.safeParse({ sort: "newest" }).success).toBe(false)
    expect(courseQuerySchema.safeParse({ page: "0" }).success).toBe(false)
    expect(courseQuerySchema.safeParse({ page: "101" }).success).toBe(false)
    expect(courseQuerySchema.safeParse({ pageSize: "0" }).success).toBe(false)
    expect(courseQuerySchema.safeParse({ pageSize: "51" }).success).toBe(false)
    expect(courseQuerySchema.safeParse({ q: "x".repeat(201) }).success).toBe(
      false
    )
  })

  it("rejects non-string filter values", () => {
    expect(
      courseQuerySchema.safeParse({ universityId: ["a", "b"] }).success
    ).toBe(false)
    expect(courseQuerySchema.safeParse({ departmentId: 42 }).success).toBe(
      false
    )
  })
})
