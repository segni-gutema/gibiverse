import { describe, expect, it } from "vitest"
import {
  questionSortSchema,
  listQuestionsQuerySchema,
  askQuestionSchema,
  postAnswerSchema,
  acceptAnswerSchema,
} from "../../src/validation/qa.js"

describe("questionSortSchema", () => {
  it("validates allowed sort options and rejects invalid values", () => {
    expect(questionSortSchema.safeParse("newest").success).toBe(true)
    expect(questionSortSchema.safeParse("unanswered").success).toBe(true)

    expect(questionSortSchema.safeParse("most_voted").success).toBe(false)
    expect(questionSortSchema.safeParse("popular").success).toBe(false)
    expect(questionSortSchema.safeParse("").success).toBe(false)
    expect(questionSortSchema.safeParse("   ").success).toBe(false)
    expect(questionSortSchema.safeParse(null).success).toBe(false)
  })
})

describe("askQuestionSchema", () => {
  it("validates complete Question payload and trims fields", () => {
    const result = askQuestionSchema.safeParse({
      title: "  How do I solve recursion?  ",
      body: "  Stuck on base case.  ",
      courseId: "  course-123  ",
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data).toEqual({
        title: "How do I solve recursion?",
        body: "Stuck on base case.",
        courseId: "course-123",
      })
    }
  })

  it("accepts special characters and unicode in Question title and body", () => {
    const result = askQuestionSchema.safeParse({
      title: "Why does O(n log n) beat O(n²)? <T extends Node> & café",
      body:
        "Using `fn(x) => x * 2` with λ-calculus & ∑ symbols (e.g. " +
        "\"quotes\", 'apostrophes', 100%).",
      courseId: "cs-201",
    })
    expect(result.success).toBe(true)
  })

  it("rejects empty or whitespace-only required fields", () => {
    expect(
      askQuestionSchema.safeParse({
        title: "",
        body: "Some body",
        courseId: "course-123",
      }).success
    ).toBe(false)
    expect(
      askQuestionSchema.safeParse({
        title: "   \t\n  ",
        body: "Some body",
        courseId: "course-123",
      }).success
    ).toBe(false)
    expect(
      askQuestionSchema.safeParse({
        title: "Valid Title",
        body: "   ",
        courseId: "course-123",
      }).success
    ).toBe(false)
    expect(
      askQuestionSchema.safeParse({
        title: "Valid Title",
        body: "Valid body",
        courseId: "",
      }).success
    ).toBe(false)
    expect(
      askQuestionSchema.safeParse({
        title: "Valid Title",
        body: "Valid body",
        courseId: "   ",
      }).success
    ).toBe(false)
  })

  it("accepts title at exact 200-char limit and rejects 201 chars", () => {
    const exactLimit = askQuestionSchema.safeParse({
      title: "a".repeat(200),
      body: "Valid body",
      courseId: "course-123",
    })
    expect(exactLimit.success).toBe(true)

    const paddedExactLimit = askQuestionSchema.safeParse({
      title: `  ${"a".repeat(200)}  `,
      body: "Valid body",
      courseId: "course-123",
    })
    expect(paddedExactLimit.success).toBe(true)

    const overLimit = askQuestionSchema.safeParse({
      title: "a".repeat(201),
      body: "Valid body",
      courseId: "course-123",
    })
    expect(overLimit.success).toBe(false)
    if (!overLimit.success) {
      expect(overLimit.error.issues[0]?.message).toBe("Title is too long")
    }
  })
})

describe("postAnswerSchema", () => {
  it("validates non-empty Answer body, trims, and accepts special characters", () => {
    const result = postAnswerSchema.safeParse({
      body: "  Here is the answer: f(n) = O(n²).  ",
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.body).toBe("Here is the answer: f(n) = O(n²).")
    }

    expect(postAnswerSchema.safeParse({ body: "" }).success).toBe(false)
    expect(postAnswerSchema.safeParse({ body: "   \n\t  " }).success).toBe(
      false
    )
  })
})

describe("acceptAnswerSchema", () => {
  it("validates Accepted Answer ID, null, or omitted default", () => {
    const validString = acceptAnswerSchema.safeParse({ answerId: "ans-456" })
    expect(validString.success).toBe(true)
    if (validString.success) {
      expect(validString.data.answerId).toBe("ans-456")
    }

    const validNull = acceptAnswerSchema.safeParse({ answerId: null })
    expect(validNull.success).toBe(true)
    if (validNull.success) {
      expect(validNull.data.answerId).toBeNull()
    }

    const validEmpty = acceptAnswerSchema.safeParse({})
    expect(validEmpty.success).toBe(true)
    if (validEmpty.success) {
      expect(validEmpty.data.answerId).toBeNull()
    }

    expect(acceptAnswerSchema.safeParse({ answerId: "" }).success).toBe(false)
    expect(acceptAnswerSchema.safeParse({ answerId: "  " }).success).toBe(false)
    expect(acceptAnswerSchema.safeParse({ answerId: 123 }).success).toBe(false)
  })
})

describe("listQuestionsQuerySchema", () => {
  it("normalizes optional filters and defaults sort to newest", () => {
    const empty = listQuestionsQuerySchema.safeParse({})
    expect(empty.success).toBe(true)
    if (empty.success) {
      expect(empty.data).toEqual({
        sort: "newest",
      })
    }

    const whitespace = listQuestionsQuerySchema.safeParse({
      courseId: "  ",
      departmentId: " dept-1 ",
      sort: " unanswered ",
    })
    expect(whitespace.success).toBe(true)
    if (whitespace.success) {
      expect(whitespace.data).toEqual({
        courseId: undefined,
        departmentId: "dept-1",
        sort: "unanswered",
      })
    }

    const invalidSort = listQuestionsQuerySchema.safeParse({ sort: "popular" })
    expect(invalidSort.success).toBe(false)
    if (!invalidSort.success) {
      expect(invalidSort.error.issues[0]?.message).toBe("Invalid sort")
    }
  })
})
