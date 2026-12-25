import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import { describe, expect, it, onTestFinished } from "vitest"
import type {
  DashboardAnswerItem,
  DashboardCounts,
  DashboardCourseMaterialItem,
  DashboardListResponse,
  DashboardQuestionItem,
} from "@gibiverse/shared/types"
import { app } from "../../src/app.js"
import db from "../../src/db/index.js"
import { qaAttachment } from "../../src/db/schema/qa-attachment.js"
import { answer, question } from "../../src/db/schema/question.js"
import {
  createAuthenticatedStudent,
  createTestScope,
  seedCourse,
  seedCourseMaterial,
  seedDepartment,
  seedQuestion,
  seedUniversity,
} from "./fixtures.js"

describe("Dashboard API endpoints (/api/dashboard/*)", () => {
  it("returns 401 when unauthenticated on all dashboard endpoints", async () => {
    const endpoints = [
      "/api/dashboard/counts",
      "/api/dashboard/course-materials",
      "/api/dashboard/questions",
      "/api/dashboard/answers",
    ]
    for (const url of endpoints) {
      const res = await app.request(url)
      expect(res.status, `Expected 401 for ${url}`).toBe(401)
    }
  })

  it("scopes counts, items, and contributed-only course facets to the signed-in User", async () => {
    const scope = createTestScope("dash_scope")
    const uni = await seedUniversity({ scope, name: "Dashboard Uni" })
    const dept = await seedDepartment({ scope, universityId: uni.id })
    const courseA = await seedCourse({
      scope,
      universityId: uni.id,
      departmentId: dept.id,
      label: "ca",
      codeTag: "AAA",
      name: "Algorithms",
    })
    const courseB = await seedCourse({
      scope,
      universityId: uni.id,
      departmentId: dept.id,
      label: "cb",
      codeTag: "BBB",
      name: "Databases",
    })
    const courseUnused = await seedCourse({
      scope,
      universityId: uni.id,
      departmentId: dept.id,
      label: "cu",
      codeTag: "CCC",
      name: "Unused Course",
    })

    const alice = await createAuthenticatedStudent({
      scope,
      label: "alice",
      name: "Alice",
    })
    const bob = await createAuthenticatedStudent({
      scope,
      label: "bob",
      name: "Bob",
    })

    // Alice materials in courseA
    const matA1 = await seedCourseMaterial({
      scope,
      courseId: courseA.id,
      userId: alice.userId,
      label: "ma1",
      title: "Zebra Notes",
      courseMaterialType: "notes",
      academicPeriod: "2025/2026 semester 1",
      createdAt: new Date("2025-01-10T10:00:00Z"),
    })
    const matA2 = await seedCourseMaterial({
      scope,
      courseId: courseA.id,
      userId: alice.userId,
      label: "ma2",
      title: "Alpha Exam",
      courseMaterialType: "exam",
      academicPeriod: "2026/2027 semester 2",
      createdAt: new Date("2025-02-10T10:00:00Z"),
    })
    // Bob material in courseUnused (must never appear in Alice's list or course facets)
    await seedCourseMaterial({
      scope,
      courseId: courseUnused.id,
      userId: bob.userId,
      label: "mb1",
      title: "Bob Secret Slides",
      courseMaterialType: "slides",
    })

    // Alice questions: one unanswered in courseA, one open with answer in courseB, one accepted in courseB
    const qUnanswered = await seedQuestion({
      scope,
      courseId: courseA.id,
      userId: alice.userId,
      label: "qa1",
      title: "Dijkstra priority queue question",
      body: "How does decrease-key work?",
      answerCount: 0,
      createdAt: new Date("2025-01-01T10:00:00Z"),
    })
    const qOpen = await seedQuestion({
      scope,
      courseId: courseB.id,
      userId: alice.userId,
      label: "qa2",
      title: "B-tree split question",
      body: "Explaining page splitting in Postgres.",
      answerCount: 2,
      createdAt: new Date("2025-02-01T10:00:00Z"),
    })
    const qAccepted = await seedQuestion({
      scope,
      courseId: courseB.id,
      userId: alice.userId,
      label: "qa3",
      title: "MVCC snapshot question",
      body: "How do visibility maps interact with vacuum?",
      answerCount: 1,
      createdAt: new Date("2025-03-01T10:00:00Z"),
    })

    // Bob question in courseUnused (must not appear for Alice)
    const bobQ = await seedQuestion({
      scope,
      courseId: courseUnused.id,
      userId: bob.userId,
      label: "qb1",
      title: "Bob Private Question",
      answerCount: 1,
    })

    // Answers by Alice: one accepted on bobQ, one regular on qOpen
    const ansAcceptedId = scope.id("ans_acc")
    const ansRegularId = scope.id("ans_reg")
    await db.insert(answer).values([
      {
        id: ansAcceptedId,
        body: "Use repeatable read snapshots cleanly.",
        questionId: bobQ.id,
        userId: alice.userId,
        createdAt: new Date("2025-01-15T10:00:00Z"),
      },
      {
        id: ansRegularId,
        body: "Split the full node around its median key.",
        questionId: qOpen.id,
        userId: alice.userId,
        createdAt: new Date("2025-03-15T10:00:00Z"),
      },
    ])
    onTestFinished(async () => {
      await db.delete(answer).where(eq(answer.id, ansAcceptedId))
      await db.delete(answer).where(eq(answer.id, ansRegularId))
    })

    // Mark ansAcceptedId as accepted on bobQ
    await db
      .update(question)
      .set({ acceptedAnswerId: ansAcceptedId })
      .where(eq(question.id, bobQ.id))

    // Mark a Bob answer as accepted on Alice's qAccepted
    const bobAnsId = scope.id("bob_ans")
    await db.insert(answer).values({
      id: bobAnsId,
      body: "Visibility maps track all-visible pages.",
      questionId: qAccepted.id,
      userId: bob.userId,
    })
    onTestFinished(async () => {
      await db.delete(answer).where(eq(answer.id, bobAnsId))
    })
    await db
      .update(question)
      .set({ acceptedAnswerId: bobAnsId })
      .where(eq(question.id, qAccepted.id))

    // Add an Attachment to qOpen to verify attachmentCount + attachments array are returned
    const attId = `att_${randomUUID()}`
    await db.insert(qaAttachment).values({
      id: attId,
      questionId: qOpen.id,
      filePath: `qa-attachments/question/${qOpen.id}/${attId}/diagram.png`,
      fileName: "diagram.png",
      mimeType: "image/png",
      fileSize: 1234,
      altText: "B-tree diagram",
      sortOrder: 0,
    })
    onTestFinished(async () => {
      await db.delete(qaAttachment).where(eq(qaAttachment.id, attId))
    })

    // 1. Counts endpoint
    const countsRes = await app.request("/api/dashboard/counts", {
      headers: { cookie: alice.cookie },
    })
    expect(countsRes.status).toBe(200)
    const counts = (await countsRes.json()) as DashboardCounts
    expect(counts).toEqual({ materials: 2, questions: 3, answers: 2 })

    // 2. Course Materials: scoping, contributed-only courses, filters, sorts
    const matRes = await app.request("/api/dashboard/course-materials", {
      headers: { cookie: alice.cookie },
    })
    expect(matRes.status).toBe(200)
    const matBody =
      (await matRes.json()) as DashboardListResponse<DashboardCourseMaterialItem>
    expect(matBody.items.map((i) => i.id)).toEqual([matA2.id, matA1.id])
    expect(matBody.courses.map((c) => c.id)).toEqual([courseA.id])
    expect(matBody.counts).toEqual({ materials: 2, questions: 3, answers: 2 })

    // Filter by type + search period + sort title-asc
    const matFilteredRes = await app.request(
      "/api/dashboard/course-materials?type=notes&q=2025%2F2026&sort=oldest",
      { headers: { cookie: alice.cookie } }
    )
    expect(matFilteredRes.status).toBe(200)
    const matFiltered =
      (await matFilteredRes.json()) as DashboardListResponse<DashboardCourseMaterialItem>
    expect(matFiltered.items.map((i) => i.id)).toEqual([matA1.id])
    // Contributed-only course facet remains available even while filtered
    expect(matFiltered.courses.map((c) => c.id)).toEqual([courseA.id])

    const matAlphaRes = await app.request(
      "/api/dashboard/course-materials?sort=title-asc",
      { headers: { cookie: alice.cookie } }
    )
    const matAlpha =
      (await matAlphaRes.json()) as DashboardListResponse<DashboardCourseMaterialItem>
    expect(matAlpha.items.map((i) => i.title)).toEqual([
      "Alpha Exam",
      "Zebra Notes",
    ])

    // 3. Questions: statuses, sorts, search, attachments, contributed-only courses
    const qAllRes = await app.request(
      "/api/dashboard/questions?sort=most-answers",
      { headers: { cookie: alice.cookie } }
    )
    expect(qAllRes.status).toBe(200)
    const qAll =
      (await qAllRes.json()) as DashboardListResponse<DashboardQuestionItem>
    expect(qAll.items.map((i) => i.id)).toEqual([
      qOpen.id,
      qAccepted.id,
      qUnanswered.id,
    ])
    expect(qAll.courses.map((c) => c.id).sort()).toEqual(
      [courseA.id, courseB.id].sort()
    )
    const openItem = qAll.items.find((i) => i.id === qOpen.id)
    expect(openItem?.attachmentCount).toBe(1)
    expect(openItem?.attachments[0]?.altText).toBe("B-tree diagram")

    const qAcceptedRes = await app.request(
      "/api/dashboard/questions?status=accepted",
      { headers: { cookie: alice.cookie } }
    )
    const qAcceptedBody =
      (await qAcceptedRes.json()) as DashboardListResponse<DashboardQuestionItem>
    expect(qAcceptedBody.items.map((i) => i.id)).toEqual([qAccepted.id])

    const qOpenRes = await app.request("/api/dashboard/questions?status=open", {
      headers: { cookie: alice.cookie },
    })
    const qOpenBody =
      (await qOpenRes.json()) as DashboardListResponse<DashboardQuestionItem>
    expect(qOpenBody.items.map((i) => i.id).sort()).toEqual(
      [qOpen.id, qUnanswered.id].sort()
    )

    const qUnansweredRes = await app.request(
      "/api/dashboard/questions?status=unanswered",
      { headers: { cookie: alice.cookie } }
    )
    const qUnansweredBody =
      (await qUnansweredRes.json()) as DashboardListResponse<DashboardQuestionItem>
    expect(qUnansweredBody.items.map((i) => i.id)).toEqual([qUnanswered.id])

    // 4. Answers: accepted status, accepted-first sort, search by question title / body / course code
    const aFirstRes = await app.request(
      "/api/dashboard/answers?sort=accepted-first",
      { headers: { cookie: alice.cookie } }
    )
    expect(aFirstRes.status).toBe(200)
    const aFirst =
      (await aFirstRes.json()) as DashboardListResponse<DashboardAnswerItem>
    expect(aFirst.items.map((i) => i.id)).toEqual([ansAcceptedId, ansRegularId])
    expect(aFirst.items[0]?.isAccepted).toBe(true)
    expect(aFirst.items[1]?.isAccepted).toBe(false)
    expect(aFirst.courses.map((c) => c.id).sort()).toEqual(
      [courseB.id, courseUnused.id].sort()
    )

    const aAcceptedOnlyRes = await app.request(
      `/api/dashboard/answers?status=accepted&q=${encodeURIComponent("Bob Private")}`,
      { headers: { cookie: alice.cookie } }
    )
    const aAcceptedOnly =
      (await aAcceptedOnlyRes.json()) as DashboardListResponse<DashboardAnswerItem>
    expect(aAcceptedOnly.items.map((i) => i.id)).toEqual([ansAcceptedId])
  })

  it("paginates dashboard items at 20 items per page", async () => {
    const scope = createTestScope("dash_page")
    const uni = await seedUniversity({ scope })
    const dept = await seedDepartment({ scope, universityId: uni.id })
    const crs = await seedCourse({
      scope,
      universityId: uni.id,
      departmentId: dept.id,
      codeTag: "PAG",
    })
    const student = await createAuthenticatedStudent({
      scope,
      label: "pager",
    })

    for (let i = 1; i <= 21; i++) {
      await seedCourseMaterial({
        scope,
        courseId: crs.id,
        userId: student.userId,
        label: `pmat_${i}`,
        title: `Lecture ${String(i).padStart(2, "0")}`,
        createdAt: new Date(Date.UTC(2025, 0, i)),
      })
    }

    const page1Res = await app.request("/api/dashboard/course-materials", {
      headers: { cookie: student.cookie },
    })
    expect(page1Res.status).toBe(200)
    const page1 =
      (await page1Res.json()) as DashboardListResponse<DashboardCourseMaterialItem>
    expect(page1.items).toHaveLength(20)
    expect(page1.page).toBe(1)
    expect(page1.pageSize).toBe(20)
    expect(page1.total).toBe(21)
    expect(page1.totalPages).toBe(2)
    expect(page1.hasMore).toBe(true)

    const page2Res = await app.request(
      "/api/dashboard/course-materials?page=2",
      { headers: { cookie: student.cookie } }
    )
    expect(page2Res.status).toBe(200)
    const page2 =
      (await page2Res.json()) as DashboardListResponse<DashboardCourseMaterialItem>
    expect(page2.items).toHaveLength(1)
    expect(page2.page).toBe(2)
    expect(page2.hasMore).toBe(false)
    expect(page2.items[0]?.title).toBe("Lecture 01")
  })
})
