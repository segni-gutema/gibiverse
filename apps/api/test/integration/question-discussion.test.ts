import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { app } from "../../src/app.js"
import db from "../../src/db/index.js"
import { answer, question } from "../../src/db/schema/question.js"
import {
  createAuthenticatedStudent,
  createTestScope,
  seedAcademicHierarchy,
  seedQuestion,
} from "./fixtures.js"
import { seedAnswer } from "./qa-helpers.js"

describe("Question discussion API integration", () => {
  it("POST /api/questions/:id/answers requires authentication", async () => {
    const scope = createTestScope("qd_ans_auth")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "QD" })
    const author = await createAuthenticatedStudent({ scope, label: "author" })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.userId,
    })

    const res = await app.request(`/api/questions/${seededQ.id}/answers`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: "Here is the Answer" }),
    })
    expect(res.status).toBe(401)
  })

  it("POST /api/questions/:id/answers validates empty Answer body", async () => {
    const scope = createTestScope("qd_ans_empty")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "QD" })
    const author = await createAuthenticatedStudent({ scope, label: "author" })
    const respondent = await createAuthenticatedStudent({
      scope,
      label: "respondent",
    })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.userId,
    })

    const res = await app.request(`/api/questions/${seededQ.id}/answers`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: respondent.cookie,
      },
      body: JSON.stringify({ body: "   " }),
    })
    expect(res.status).toBe(400)
    const data = (await res.json()) as { error: string }
    expect(data.error).toMatch(/body/i)
  })

  it("POST /api/questions/:id/answers rejects Answer body exceeding 20,000 characters at route boundary", async () => {
    const scope = createTestScope("qd_ans_long")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "QD" })
    const author = await createAuthenticatedStudent({ scope, label: "author" })
    const respondent = await createAuthenticatedStudent({
      scope,
      label: "respondent",
    })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.userId,
    })

    const res = await app.request(`/api/questions/${seededQ.id}/answers`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: respondent.cookie,
      },
      body: JSON.stringify({ body: "a".repeat(20_001) }),
    })
    expect(res.status).toBe(400)
    const data = (await res.json()) as { error: string }
    expect(data.error).toMatch(/body/i)
  })

  it("POST /api/questions/:id/answers returns 404 for non-existent Question", async () => {
    const scope = createTestScope("qd_ans_404")
    const respondent = await createAuthenticatedStudent({
      scope,
      label: "respondent",
    })

    const res = await app.request("/api/questions/non-existent-id/answers", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: respondent.cookie,
      },
      body: JSON.stringify({ body: "An Answer to nothing" }),
    })
    expect(res.status).toBe(404)
  })

  it("POST /api/questions/:id/answers creates Answer and increments answerCount", async () => {
    const scope = createTestScope("qd_ans_create")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "QD" })
    const author = await createAuthenticatedStudent({ scope, label: "author" })
    const respondent = await createAuthenticatedStudent({
      scope,
      label: "respondent",
    })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.userId,
    })

    const res = await app.request(`/api/questions/${seededQ.id}/answers`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: respondent.cookie,
      },
      body: JSON.stringify({
        body: "Track prev, curr, and next pointers while traversing.",
      }),
    })
    expect(res.status).toBe(201)
    const data = (await res.json()) as {
      id: string
      body: string
      questionId: string
      userId: string
      createdAt: string
    }
    expect(data.id).toBeTruthy()
    expect(data.body).toBe(
      "Track prev, curr, and next pointers while traversing."
    )
    expect(data.questionId).toBe(seededQ.id)
    expect(data.userId).toBe(respondent.userId)
    expect("voteScore" in data).toBe(false)

    const [qRow] = await db
      .select({ answerCount: question.answerCount })
      .from(question)
      .where(eq(question.id, seededQ.id))
    expect(qRow?.answerCount).toBe(1)

    const [ansRow] = await db
      .select()
      .from(answer)
      .where(eq(answer.id, data.id))
    expect(ansRow).toBeDefined()
    expect(ansRow?.questionId).toBe(seededQ.id)
  })

  it("POST /api/questions/:id/answers preserves special-character payloads", async () => {
    const scope = createTestScope("qd_ans_special")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "QD" })
    const author = await createAuthenticatedStudent({ scope, label: "author" })
    const respondent = await createAuthenticatedStudent({
      scope,
      label: "respondent",
    })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.userId,
    })

    const specialBody =
      "Use `prev = null`; <script>alert('xss')</script> & O(n) — \"pointer\" swap"

    const res = await app.request(`/api/questions/${seededQ.id}/answers`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: respondent.cookie,
      },
      body: JSON.stringify({ body: specialBody }),
    })
    expect(res.status).toBe(201)
    const data = (await res.json()) as { id: string; body: string }
    expect(data.body).toBe(specialBody)

    const [ansRow] = await db
      .select({ body: answer.body })
      .from(answer)
      .where(eq(answer.id, data.id))
    expect(ansRow?.body).toBe(specialBody)
  })

  it("foreign key cascades delete Answers when Question is deleted", async () => {
    const scope = createTestScope("qd_cascade")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "QD" })
    const author = await createAuthenticatedStudent({ scope, label: "author" })
    const respondent = await createAuthenticatedStudent({
      scope,
      label: "respondent",
    })
    const tempQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.userId,
      title: "Temporary Question for Cascade Test",
      body: "This Question will be deleted.",
    })
    const tempAns = await seedAnswer({
      scope,
      questionId: tempQ.id,
      userId: respondent.userId,
      body: "Temporary Answer to be cascaded.",
    })

    await db.delete(question).where(eq(question.id, tempQ.id))

    const [remainingAns] = await db
      .select()
      .from(answer)
      .where(eq(answer.id, tempAns.id))
    expect(remainingAns).toBeUndefined()
  })

  it("POST /api/questions/:id/accept requires authentication", async () => {
    const scope = createTestScope("qd_accept_auth")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "QD" })
    const author = await createAuthenticatedStudent({ scope, label: "author" })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.userId,
    })

    const res = await app.request(`/api/questions/${seededQ.id}/accept`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ answerId: "some-id" }),
    })
    expect(res.status).toBe(401)
  })

  it("POST /api/questions/:id/accept rejects invalid answerId at route boundary", async () => {
    const scope = createTestScope("qd_accept_invalid")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "QD" })
    const author = await createAuthenticatedStudent({ scope, label: "author" })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.userId,
    })

    const res = await app.request(`/api/questions/${seededQ.id}/accept`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: author.cookie,
      },
      body: JSON.stringify({ answerId: "   " }),
    })
    expect(res.status).toBe(400)
    const err = (await res.json()) as { error: string }
    expect(err.error).toMatch(/answer/i)
  })

  it("POST /api/questions/:id/accept rejects non-author Student with 403 Forbidden", async () => {
    const scope = createTestScope("qd_accept_403")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "QD" })
    const author = await createAuthenticatedStudent({ scope, label: "author" })
    const respondent = await createAuthenticatedStudent({
      scope,
      label: "respondent",
    })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.userId,
    })
    const ans = await seedAnswer({
      scope,
      questionId: seededQ.id,
      userId: respondent.userId,
      body: "A good solution",
    })

    const res = await app.request(`/api/questions/${seededQ.id}/accept`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: respondent.cookie,
      },
      body: JSON.stringify({ answerId: ans.id }),
    })
    expect(res.status).toBe(403)
    const err = (await res.json()) as { error: string }
    expect(err.error).toMatch(/only the question author/i)
  })

  it("POST /api/questions/:id/accept validates Answer belongs to the Question", async () => {
    const scope = createTestScope("qd_accept_other_q")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "QD" })
    const author = await createAuthenticatedStudent({ scope, label: "author" })
    const respondent = await createAuthenticatedStudent({
      scope,
      label: "respondent",
    })
    const firstQ = await seedQuestion({
      scope,
      label: "q1",
      courseId: academic.courseId,
      userId: author.userId,
    })
    const otherQ = await seedQuestion({
      scope,
      label: "q2",
      courseId: academic.courseId,
      userId: author.userId,
    })
    const otherAns = await seedAnswer({
      scope,
      questionId: otherQ.id,
      userId: respondent.userId,
      body: "Answer to another Question",
    })

    const res = await app.request(`/api/questions/${firstQ.id}/accept`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: author.cookie,
      },
      body: JSON.stringify({ answerId: otherAns.id }),
    })
    expect(res.status).toBe(400)
    const err = (await res.json()) as { error: string }
    expect(err.error).toMatch(/answer does not belong to this question/i)
  })

  it("Question author can accept, change, and unaccept an Accepted Answer", async () => {
    const scope = createTestScope("qd_accept_lifecycle")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "QD" })
    const author = await createAuthenticatedStudent({ scope, label: "author" })
    const respondent = await createAuthenticatedStudent({
      scope,
      label: "respondent",
    })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.userId,
    })
    const ans1 = await seedAnswer({
      scope,
      label: "ans1",
      questionId: seededQ.id,
      userId: respondent.userId,
      body: "Solution 1",
    })
    const ans2 = await seedAnswer({
      scope,
      label: "ans2",
      questionId: seededQ.id,
      userId: respondent.userId,
      body: "Solution 2 (better)",
    })

    // 1. Author marks ans1 as Accepted Answer
    const accept1Res = await app.request(
      `/api/questions/${seededQ.id}/accept`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: author.cookie,
        },
        body: JSON.stringify({ answerId: ans1.id }),
      }
    )
    expect(accept1Res.status).toBe(200)
    const accept1Data = (await accept1Res.json()) as {
      acceptedAnswerId: string | null
    }
    expect(accept1Data.acceptedAnswerId).toBe(ans1.id)

    const [dbQ1] = await db
      .select({ acceptedAnswerId: question.acceptedAnswerId })
      .from(question)
      .where(eq(question.id, seededQ.id))
    expect(dbQ1?.acceptedAnswerId).toBe(ans1.id)

    // 2. Author changes Accepted Answer to ans2
    const accept2Res = await app.request(
      `/api/questions/${seededQ.id}/accept`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: author.cookie,
        },
        body: JSON.stringify({ answerId: ans2.id }),
      }
    )
    expect(accept2Res.status).toBe(200)
    const accept2Data = (await accept2Res.json()) as {
      acceptedAnswerId: string | null
    }
    expect(accept2Data.acceptedAnswerId).toBe(ans2.id)

    const [dbQ2] = await db
      .select({ acceptedAnswerId: question.acceptedAnswerId })
      .from(question)
      .where(eq(question.id, seededQ.id))
    expect(dbQ2?.acceptedAnswerId).toBe(ans2.id)

    // 3. Author unaccepts by sending null
    const unmarkRes = await app.request(`/api/questions/${seededQ.id}/accept`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: author.cookie,
      },
      body: JSON.stringify({ answerId: null }),
    })
    expect(unmarkRes.status).toBe(200)
    const unmarkData = (await unmarkRes.json()) as {
      acceptedAnswerId: string | null
    }
    expect(unmarkData.acceptedAnswerId).toBeNull()

    const [dbQ3] = await db
      .select({ acceptedAnswerId: question.acceptedAnswerId })
      .from(question)
      .where(eq(question.id, seededQ.id))
    expect(dbQ3?.acceptedAnswerId).toBeNull()
  })

  it("GET /api/questions/:id returns 404 for non-existent Question", async () => {
    const res = await app.request("/api/questions/non-existent-id")
    expect(res.status).toBe(404)
  })

  it("GET /api/questions/:id returns Question with author, Course, and Answers in chronological order", async () => {
    const scope = createTestScope("qd_detail")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "QD" })
    const author = await createAuthenticatedStudent({
      scope,
      label: "author",
      name: "Author Student",
    })
    const respondent = await createAuthenticatedStudent({
      scope,
      label: "respondent",
      name: "Respondent Student",
    })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.userId,
      title: "Detailed Question Discussion",
      body: "Testing chronological Answer ordering.",
    })
    const baseTime = Date.now()
    const a1 = await seedAnswer({
      scope,
      label: "a1",
      questionId: seededQ.id,
      userId: respondent.userId,
      body: "First chronological Answer",
      createdAt: new Date(baseTime - 10_000),
    })
    const a2 = await seedAnswer({
      scope,
      label: "a2",
      questionId: seededQ.id,
      userId: author.userId,
      body: "Second chronological Answer",
      createdAt: new Date(baseTime),
    })

    const acceptRes = await app.request(`/api/questions/${seededQ.id}/accept`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: author.cookie,
      },
      body: JSON.stringify({ answerId: a2.id }),
    })
    expect(acceptRes.status).toBe(200)

    const detailRes = await app.request(`/api/questions/${seededQ.id}`)
    expect(detailRes.status).toBe(200)
    const detail = (await detailRes.json()) as {
      id: string
      title: string
      body: string
      courseId: string
      courseCode: string
      courseName: string
      studentId: string
      studentName: string
      acceptedAnswerId: string | null
      answers: Array<{
        id: string
        body: string
        studentId: string
        studentName: string
        isAccepted: boolean
        createdAt: string
      }>
    }

    expect(detail.id).toBe(seededQ.id)
    expect(detail.title).toBe("Detailed Question Discussion")
    expect(detail.studentId).toBe(author.userId)
    expect(detail.studentName).toBe("Author Student")
    expect(detail.courseId).toBe(academic.courseId)
    expect(detail.acceptedAnswerId).toBe(a2.id)
    expect(detail.answers).toHaveLength(2)

    expect(detail.answers[0]?.id).toBe(a1.id)
    expect(detail.answers[0]?.body).toBe("First chronological Answer")
    expect(detail.answers[0]?.studentName).toBe("Respondent Student")
    expect(detail.answers[0]?.isAccepted).toBe(false)

    expect(detail.answers[1]?.id).toBe(a2.id)
    expect(detail.answers[1]?.body).toBe("Second chronological Answer")
    expect(detail.answers[1]?.studentName).toBe("Author Student")
    expect(detail.answers[1]?.isAccepted).toBe(true)
  })
})
