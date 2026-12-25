import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { app } from "../../src/app.js"
import db from "../../src/db/index.js"
import { question } from "../../src/db/schema/question.js"
import {
  createAuthenticatedStudent,
  createTestScope,
  seedAcademicHierarchy,
} from "./fixtures.js"
import { registerQuestionCleanup } from "./qa-helpers.js"

describe("Questions creation API integration", () => {
  it("POST /api/questions requires authentication", async () => {
    const scope = createTestScope("q_auth")
    const academic = await seedAcademicHierarchy({
      scope,
      courseName: "Question Course",
      courseCodeTag: "Q",
    })

    const res = await app.request("/api/questions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "How does recursion work?",
        body: "I am stuck on the base case.",
        courseId: academic.courseId,
      }),
    })
    expect(res.status).toBe(401)
  })

  it("POST /api/questions rejects missing title, body, or Course", async () => {
    const scope = createTestScope("q_invalid")
    const student = await createAuthenticatedStudent({
      scope,
      label: "question",
      name: "Question Student",
    })

    const res = await app.request("/api/questions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        title: "",
        body: "Missing title and course",
        courseId: "",
      }),
    })
    expect(res.status).toBe(400)
    const payload = (await res.json()) as { error: string }
    expect(payload.error).toMatch(/title|course|body/i)
  })

  it("POST /api/questions rejects whitespace-only body", async () => {
    const scope = createTestScope("q_empty_body")
    const academic = await seedAcademicHierarchy({
      scope,
      courseName: "Question Course",
      courseCodeTag: "QB",
    })
    const student = await createAuthenticatedStudent({
      scope,
      label: "question",
      name: "Question Student",
    })

    const res = await app.request("/api/questions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        title: "Valid Question Title",
        body: "   ",
        courseId: academic.courseId,
      }),
    })
    expect(res.status).toBe(400)
    const payload = (await res.json()) as { error: string }
    expect(payload.error).toMatch(/body/i)
  })

  it("POST /api/questions creates a Question for the authenticated Student", async () => {
    const scope = createTestScope("q_create")
    const academic = await seedAcademicHierarchy({
      scope,
      courseName: "Question Course",
      courseCodeTag: "QC",
    })
    const student = await createAuthenticatedStudent({
      scope,
      label: "question",
      name: "Question Student",
    })

    const res = await app.request("/api/questions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        title: "What is Big-O of binary search?",
        body: "Looking for a clear explanation of the time complexity.",
        courseId: academic.courseId,
      }),
    })
    expect(res.status).toBe(201)
    const payload = (await res.json()) as {
      id: string
      title: string
      body: string
      courseId: string
      userId: string
      answerCount: number
    }

    registerQuestionCleanup(payload.id)
    expect(payload.title).toBe("What is Big-O of binary search?")
    expect(payload.body).toBe(
      "Looking for a clear explanation of the time complexity."
    )
    expect(payload.courseId).toBe(academic.courseId)
    expect(payload.userId).toBe(student.userId)
    expect("voteScore" in payload).toBe(false)
    expect(payload.answerCount).toBe(0)

    const [row] = await db
      .select()
      .from(question)
      .where(eq(question.id, payload.id))
    expect(row).toBeDefined()
    expect(row?.userId).toBe(student.userId)
    expect(row?.title).toBe("What is Big-O of binary search?")
  })

  it("POST /api/questions rejects title exceeding 200 characters at route boundary", async () => {
    const scope = createTestScope("q_long_title")
    const academic = await seedAcademicHierarchy({
      scope,
      courseName: "Question Course",
      courseCodeTag: "QLT",
    })
    const student = await createAuthenticatedStudent({
      scope,
      label: "question",
      name: "Question Student",
    })

    const res = await app.request("/api/questions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        title: "a".repeat(201),
        body: "Valid body text",
        courseId: academic.courseId,
      }),
    })
    expect(res.status).toBe(400)
    const payload = (await res.json()) as { error: string }
    expect(payload.error).toMatch(/title/i)
  })

  it("POST /api/questions rejects Question body exceeding 20,000 characters at route boundary", async () => {
    const scope = createTestScope("q_long_body")
    const academic = await seedAcademicHierarchy({
      scope,
      courseName: "Question Course",
      courseCodeTag: "QLB",
    })
    const student = await createAuthenticatedStudent({
      scope,
      label: "question",
      name: "Question Student",
    })

    const res = await app.request("/api/questions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        title: "Valid Question Title",
        body: "a".repeat(20_001),
        courseId: academic.courseId,
      }),
    })
    expect(res.status).toBe(400)
    const payload = (await res.json()) as { error: string }
    expect(payload.error).toMatch(/body/i)
  })

  it("POST /api/questions trims whitespace on title and body", async () => {
    const scope = createTestScope("q_trim")
    const academic = await seedAcademicHierarchy({
      scope,
      courseName: "Question Course",
      courseCodeTag: "QT",
    })
    const student = await createAuthenticatedStudent({
      scope,
      label: "question",
      name: "Question Student",
    })

    const res = await app.request("/api/questions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        title: "   Trimmed Question Title   ",
        body: "   Trimmed body content.   ",
        courseId: academic.courseId,
      }),
    })
    expect(res.status).toBe(201)
    const payload = (await res.json()) as {
      id: string
      title: string
      body: string
    }
    registerQuestionCleanup(payload.id)
    expect(payload.title).toBe("Trimmed Question Title")
    expect(payload.body).toBe("Trimmed body content.")
  })

  it("POST /api/questions preserves special-character payloads without corruption", async () => {
    const scope = createTestScope("q_special")
    const academic = await seedAcademicHierarchy({
      scope,
      courseName: "Question Course",
      courseCodeTag: "QS",
    })
    const student = await createAuthenticatedStudent({
      scope,
      label: "question",
      name: "Question Student",
    })

    const specialTitle = `How to escape ' OR '1'='1 and <img src=x onerror=alert(1)>?`
    const specialBody =
      'Line 1: $\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}$\nLine 2: `SELECT * FROM "question"` & <b>bold</b>'

    const res = await app.request("/api/questions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        title: specialTitle,
        body: specialBody,
        courseId: academic.courseId,
      }),
    })
    expect(res.status).toBe(201)
    const payload = (await res.json()) as {
      id: string
      title: string
      body: string
    }
    registerQuestionCleanup(payload.id)
    expect(payload.title).toBe(specialTitle)
    expect(payload.body).toBe(specialBody)

    const [row] = await db
      .select()
      .from(question)
      .where(eq(question.id, payload.id))
    expect(row?.title).toBe(specialTitle)
    expect(row?.body).toBe(specialBody)
  })
})
