import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { app } from "../../src/app.js"
import db from "../../src/db/index.js"
import { answer, question } from "../../src/db/schema/question.js"
import { vote } from "../../src/db/schema/vote.js"
import {
  createAuthenticatedStudent,
  createTestScope,
  seedAcademicHierarchy,
  seedQuestion,
} from "./fixtures.js"
import {
  registerTargetVotesCleanup,
  registerVoteCleanupById,
  seedAnswer,
} from "./qa-helpers.js"

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false
  const candidate = err as {
    code?: string
    message?: string
    cause?: { code?: string; message?: string }
  }
  const code = candidate.code ?? candidate.cause?.code
  const msg = `${candidate.message ?? ""} ${candidate.cause?.message ?? ""}`
  return code === "23505" || /unique/i.test(msg)
}

describe("Votes HTTP API integration", () => {
  it("POST /api/votes requires authentication", async () => {
    const scope = createTestScope("vote_auth")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "VT" })
    const author = await createAuthenticatedStudent({ scope, label: "author" })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.userId,
    })

    const res = await app.request("/api/votes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        targetType: "question",
        targetId: seededQ.id,
        value: 1,
      }),
    })
    expect(res.status).toBe(401)
  })

  it("POST /api/votes validates input payload", async () => {
    const scope = createTestScope("vote_invalid")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "VT" })
    const student = await createAuthenticatedStudent({ scope, label: "alpha" })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: student.userId,
    })

    const badType = await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        targetType: "resource",
        targetId: seededQ.id,
        value: 1,
      }),
    })
    expect(badType.status).toBe(400)

    const badValue = await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        targetType: "question",
        targetId: seededQ.id,
        value: 0,
      }),
    })
    expect(badValue.status).toBe(400)

    const missingTarget = await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        targetType: "question",
        targetId: "",
        value: 1,
      }),
    })
    expect(missingTarget.status).toBe(400)
  })

  it("POST /api/votes returns 404 for non-existent target", async () => {
    const scope = createTestScope("vote_404")
    const student = await createAuthenticatedStudent({ scope, label: "alpha" })

    const res1 = await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        targetType: "question",
        targetId: "non-existent-question-id",
        value: 1,
      }),
    })
    expect(res1.status).toBe(404)

    const res2 = await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        targetType: "answer",
        targetId: "non-existent-answer-id",
        value: 1,
      }),
    })
    expect(res2.status).toBe(404)
  })

  it("POST /api/votes handles Question upvote (+1), toggle off, downvote (-1), and direction reversal", async () => {
    const scope = createTestScope("vote_q_lifecycle")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "VT" })
    const student = await createAuthenticatedStudent({ scope, label: "alpha" })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: student.userId,
    })
    registerTargetVotesCleanup(seededQ.id)

    // 1. Upvote (+1)
    const upRes = await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        targetType: "question",
        targetId: seededQ.id,
        value: 1,
      }),
    })
    expect(upRes.status).toBe(200)
    const upData = (await upRes.json()) as {
      score: number
      studentVote: number | null
    }
    expect(upData.score).toBe(1)
    expect(upData.studentVote).toBe(1)

    const [q1] = await db
      .select({ voteScore: question.voteScore })
      .from(question)
      .where(eq(question.id, seededQ.id))
    expect(q1?.voteScore).toBe(1)

    // 2. Toggle off
    const toggleRes = await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        targetType: "question",
        targetId: seededQ.id,
        value: 1,
      }),
    })
    expect(toggleRes.status).toBe(200)
    const toggleData = (await toggleRes.json()) as {
      score: number
      studentVote: number | null
    }
    expect(toggleData.score).toBe(0)
    expect(toggleData.studentVote).toBeNull()

    const [q2] = await db
      .select({ voteScore: question.voteScore })
      .from(question)
      .where(eq(question.id, seededQ.id))
    expect(q2?.voteScore).toBe(0)

    // 3. Downvote (-1)
    const downRes = await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        targetType: "question",
        targetId: seededQ.id,
        value: -1,
      }),
    })
    expect(downRes.status).toBe(200)
    const downData = (await downRes.json()) as {
      score: number
      studentVote: number | null
    }
    expect(downData.score).toBe(-1)
    expect(downData.studentVote).toBe(-1)

    // 4. Direction reversal (-1 to +1)
    const switchRes = await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        targetType: "question",
        targetId: seededQ.id,
        value: 1,
      }),
    })
    expect(switchRes.status).toBe(200)
    const switchData = (await switchRes.json()) as {
      score: number
      studentVote: number | null
    }
    expect(switchData.score).toBe(1)
    expect(switchData.studentVote).toBe(1)
  })

  it("POST /api/votes supports voting on Answers", async () => {
    const scope = createTestScope("vote_ans")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "VT" })
    const studentA = await createAuthenticatedStudent({ scope, label: "alpha" })
    const studentB = await createAuthenticatedStudent({ scope, label: "beta" })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: studentA.userId,
    })
    const seededA = await seedAnswer({
      scope,
      questionId: seededQ.id,
      userId: studentB.userId,
    })

    const upRes = await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: studentA.cookie,
      },
      body: JSON.stringify({
        targetType: "answer",
        targetId: seededA.id,
        value: 1,
      }),
    })
    expect(upRes.status).toBe(200)
    const upData = (await upRes.json()) as {
      score: number
      studentVote: number | null
    }
    expect(upData.score).toBe(1)
    expect(upData.studentVote).toBe(1)

    const [a1] = await db
      .select({ voteScore: answer.voteScore })
      .from(answer)
      .where(eq(answer.id, seededA.id))
    expect(a1?.voteScore).toBe(1)

    const downRes = await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: studentA.cookie,
      },
      body: JSON.stringify({
        targetType: "answer",
        targetId: seededA.id,
        value: -1,
      }),
    })
    expect(downRes.status).toBe(200)
    const downData = (await downRes.json()) as {
      score: number
      studentVote: number | null
    }
    expect(downData.score).toBe(-1)
    expect(downData.studentVote).toBe(-1)

    const toggleRes = await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: studentA.cookie,
      },
      body: JSON.stringify({
        targetType: "answer",
        targetId: seededA.id,
        value: -1,
      }),
    })
    expect(toggleRes.status).toBe(200)
    const toggleData = (await toggleRes.json()) as {
      score: number
      studentVote: number | null
    }
    expect(toggleData.score).toBe(0)
    expect(toggleData.studentVote).toBeNull()
  })

  it("POST /api/votes maintains aggregate score across multiple voters", async () => {
    const scope = createTestScope("vote_multi")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "VT" })
    const studentA = await createAuthenticatedStudent({ scope, label: "alpha" })
    const studentB = await createAuthenticatedStudent({ scope, label: "beta" })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: studentA.userId,
    })
    registerTargetVotesCleanup(seededQ.id)

    const resA1 = await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: studentA.cookie,
      },
      body: JSON.stringify({
        targetType: "question",
        targetId: seededQ.id,
        value: 1,
      }),
    })
    expect(resA1.status).toBe(200)
    const dataA1 = (await resA1.json()) as { score: number }
    expect(dataA1.score).toBe(1)

    const resB1 = await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: studentB.cookie,
      },
      body: JSON.stringify({
        targetType: "question",
        targetId: seededQ.id,
        value: 1,
      }),
    })
    expect(resB1.status).toBe(200)
    const dataB1 = (await resB1.json()) as { score: number }
    expect(dataB1.score).toBe(2)

    const resA2 = await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: studentA.cookie,
      },
      body: JSON.stringify({
        targetType: "question",
        targetId: seededQ.id,
        value: -1,
      }),
    })
    expect(resA2.status).toBe(200)
    const dataA2 = (await resA2.json()) as { score: number }
    expect(dataA2.score).toBe(0)
  })

  it("database enforces unique constraint on (userId, targetType, targetId)", async () => {
    const scope = createTestScope("vote_unique")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "VT" })
    const student = await createAuthenticatedStudent({ scope, label: "alpha" })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: student.userId,
    })

    const id1 = scope.id("v1")
    const id2 = scope.id("v2")
    await db.insert(vote).values({
      id: id1,
      userId: student.userId,
      targetType: "question",
      targetId: seededQ.id,
      value: 1,
    })
    registerVoteCleanupById(id1)

    let caughtError: unknown = null
    try {
      await db.insert(vote).values({
        id: id2,
        userId: student.userId,
        targetType: "question",
        targetId: seededQ.id,
        value: -1,
      })
    } catch (err) {
      caughtError = err
    }

    expect(isUniqueViolation(caughtError)).toBe(true)
  })

  it("GET /api/questions and /:id return studentVote for authenticated Student and null for guest", async () => {
    const scope = createTestScope("vote_enrich")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "VT" })
    const studentA = await createAuthenticatedStudent({ scope, label: "alpha" })
    const studentB = await createAuthenticatedStudent({ scope, label: "beta" })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: studentA.userId,
    })
    const seededA = await seedAnswer({
      scope,
      questionId: seededQ.id,
      userId: studentB.userId,
    })
    registerTargetVotesCleanup(seededQ.id)

    await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: studentA.cookie,
      },
      body: JSON.stringify({
        targetType: "question",
        targetId: seededQ.id,
        value: 1,
      }),
    })
    await app.request("/api/votes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: studentA.cookie,
      },
      body: JSON.stringify({
        targetType: "answer",
        targetId: seededA.id,
        value: -1,
      }),
    })

    const guestDetailRes = await app.request(`/api/questions/${seededQ.id}`)
    expect(guestDetailRes.status).toBe(200)
    const guestDetail = (await guestDetailRes.json()) as {
      studentVote: number | null
      answers: Array<{ studentVote: number | null }>
    }
    expect(guestDetail.studentVote).toBeNull()
    expect(guestDetail.answers[0]?.studentVote).toBeNull()

    const authDetailRes = await app.request(`/api/questions/${seededQ.id}`, {
      headers: { cookie: studentA.cookie },
    })
    expect(authDetailRes.status).toBe(200)
    const authDetail = (await authDetailRes.json()) as {
      studentVote: number | null
      answers: Array<{ studentVote: number | null }>
    }
    expect(authDetail.studentVote).toBe(1)
    expect(authDetail.answers[0]?.studentVote).toBe(-1)

    const listRes = await app.request(
      `/api/questions?courseId=${encodeURIComponent(academic.courseId)}`,
      {
        headers: { cookie: studentA.cookie },
      }
    )
    expect(listRes.status).toBe(200)
    const listData = (await listRes.json()) as Array<{
      id: string
      studentVote: number | null
    }>
    const foundQ = listData.find((q) => q.id === seededQ.id)
    expect(foundQ?.studentVote).toBe(1)
  })

  it("concurrent Votes from multiple Students maintain score count integrity", async () => {
    const scope = createTestScope("vote_conc_multi")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "VT" })
    const author = await createAuthenticatedStudent({ scope, label: "author" })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.userId,
    })
    registerTargetVotesCleanup(seededQ.id)

    const values: Array<1 | -1> = [1, 1, -1, 1] // Expected net sum = 2
    const voters = await Promise.all(
      values.map((_, i) =>
        createAuthenticatedStudent({
          scope,
          label: `conc_${i}`,
          name: `Concurrent Student ${i}`,
        })
      )
    )

    const results = await Promise.all(
      voters.map((voter, idx) =>
        app.request("/api/votes", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: voter.cookie,
          },
          body: JSON.stringify({
            targetType: "question",
            targetId: seededQ.id,
            value: values[idx]!,
          }),
        })
      )
    )

    for (const res of results) {
      expect(res.status).toBe(200)
    }

    const [qRow] = await db
      .select({ voteScore: question.voteScore })
      .from(question)
      .where(eq(question.id, seededQ.id))
    expect(qRow?.voteScore).toBe(2)

    // Concurrent toggle off for all 4 Students
    const cleanupResults = await Promise.all(
      voters.map((voter, idx) =>
        app.request("/api/votes", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: voter.cookie,
          },
          body: JSON.stringify({
            targetType: "question",
            targetId: seededQ.id,
            value: values[idx]!,
          }),
        })
      )
    )

    for (const res of cleanupResults) {
      expect(res.status).toBe(200)
    }

    const [qRowAfter] = await db
      .select({ voteScore: question.voteScore })
      .from(question)
      .where(eq(question.id, seededQ.id))
    expect(qRowAfter?.voteScore).toBe(0)
  })

  it("concurrent rapid Vote bursts from a single Student never drift score from persisted Votes", async () => {
    const scope = createTestScope("vote_conc_burst")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "VT" })
    const student = await createAuthenticatedStudent({ scope, label: "burst" })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: student.userId,
    })
    registerTargetVotesCleanup(seededQ.id)

    const burst: Array<1 | -1> = [1, -1, 1, 1, -1, 1, -1, -1]
    const responses = await Promise.all(
      burst.map((value) =>
        app.request("/api/votes", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: student.cookie,
          },
          body: JSON.stringify({
            targetType: "question",
            targetId: seededQ.id,
            value,
          }),
        })
      )
    )

    for (const res of responses) {
      expect(res.status).toBe(200)
    }

    const persistedVotes = await db
      .select({ value: vote.value })
      .from(vote)
      .where(
        and(eq(vote.targetType, "question"), eq(vote.targetId, seededQ.id))
      )
    const [qRow] = await db
      .select({ voteScore: question.voteScore })
      .from(question)
      .where(eq(question.id, seededQ.id))

    const expectedScore = persistedVotes.reduce((sum, v) => sum + v.value, 0)
    expect(persistedVotes.length).toBeLessThanOrEqual(1)
    expect(qRow?.voteScore).toBe(expectedScore)
  })
})
