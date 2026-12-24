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
    expect(questionSortSchema.safeParse("oldest").success).toBe(true)

    expect(questionSortSchema.safeParse("unanswered").success).toBe(false)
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
      expect(overLimit.error.issues[0]?.message).toBe(
        "Title must be at most 200 characters"
      )
    }
  })

  it("accepts Question body at 20,000 chars and rejects 20,001 chars", () => {
    const exactLimit = askQuestionSchema.safeParse({
      title: "Valid Title",
      body: "a".repeat(20_000),
      courseId: "course-123",
    })
    expect(exactLimit.success).toBe(true)

    const overLimit = askQuestionSchema.safeParse({
      title: "Valid Title",
      body: "a".repeat(20_001),
      courseId: "course-123",
    })
    expect(overLimit.success).toBe(false)
    if (!overLimit.success) {
      expect(overLimit.error.issues[0]?.message).toBe(
        "Question body must be at most 20000 characters"
      )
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

  it("accepts Answer body at 20,000 chars and rejects 20,001 chars", () => {
    expect(
      postAnswerSchema.safeParse({ body: "a".repeat(20_000) }).success
    ).toBe(true)

    const overLimit = postAnswerSchema.safeParse({
      body: "a".repeat(20_001),
    })
    expect(overLimit.success).toBe(false)
    if (!overLimit.success) {
      expect(overLimit.error.issues[0]?.message).toBe(
        "Answer body must be at most 20000 characters"
      )
    }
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
  it("normalizes optional filters, unanswered flag, cursor, limit, and defaults sort to newest", () => {
    const empty = listQuestionsQuerySchema.safeParse({})
    expect(empty.success).toBe(true)
    if (empty.success) {
      expect(empty.data).toEqual({
        sort: "newest",
        limit: 20,
      })
    }

    const populated = listQuestionsQuerySchema.safeParse({
      universityId: " uni-1 ",
      courseId: "  ",
      departmentId: " dept-1 ",
      sort: " oldest ",
      unanswered: "true",
      cursor: "cur_1",
      limit: "10",
    })
    expect(populated.success).toBe(true)
    if (populated.success) {
      expect(populated.data).toEqual({
        universityId: "uni-1",
        courseId: undefined,
        departmentId: "dept-1",
        sort: "oldest",
        unanswered: true,
        cursor: "cur_1",
        limit: 10,
      })
    }

    const blankLimit = listQuestionsQuerySchema.safeParse({ limit: "" })
    expect(blankLimit.success).toBe(true)
    if (blankLimit.success) {
      expect(blankLimit.data.limit).toBe(20)
    }

    const deprecatedSort = listQuestionsQuerySchema.safeParse({
      sort: "unanswered",
    })
    expect(deprecatedSort.success).toBe(false)
    if (!deprecatedSort.success) {
      expect(deprecatedSort.error.issues[0]?.message).toBe("Invalid sort")
    }

    const invalidSort = listQuestionsQuerySchema.safeParse({ sort: "popular" })
    expect(invalidSort.success).toBe(false)
    if (!invalidSort.success) {
      expect(invalidSort.error.issues[0]?.message).toBe("Invalid sort")
    }

    expect(listQuestionsQuerySchema.safeParse({ limit: "0" }).success).toBe(
      false
    )
    expect(listQuestionsQuerySchema.safeParse({ limit: "51" }).success).toBe(
      false
    )
  })
})
