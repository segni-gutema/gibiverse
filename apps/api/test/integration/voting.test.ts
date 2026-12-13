import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import db from "../../src/db/index.js"
import { question } from "../../src/db/schema/question.js"
import { vote } from "../../src/db/schema/vote.js"
import {
  calculateVoteTransition,
  createVoting,
} from "../../src/modules/voting/index.js"
import {
  createTestScope,
  seedAcademicHierarchy,
  seedQuestion,
  seedStudent,
} from "./fixtures.js"
import { registerTargetVotesCleanup, seedAnswer } from "./qa-helpers.js"

const voting = createVoting({ db })

describe("Voting domain module integration", () => {
  it("calculateVoteTransition computes pure transition states correctly", () => {
    // Fresh Vote
    expect(calculateVoteTransition(null, 1)).toEqual({
      nextVote: 1,
      scoreDelta: 1,
    })
    expect(calculateVoteTransition(null, -1)).toEqual({
      nextVote: -1,
      scoreDelta: -1,
    })

    // Toggle off
    expect(calculateVoteTransition(1, 1)).toEqual({
      nextVote: null,
      scoreDelta: -1,
    })
    expect(calculateVoteTransition(-1, -1)).toEqual({
      nextVote: null,
      scoreDelta: 1,
    })

    // Direction reversal
    expect(calculateVoteTransition(1, -1)).toEqual({
      nextVote: -1,
      scoreDelta: -2,
    })
    expect(calculateVoteTransition(-1, 1)).toEqual({
      nextVote: 1,
      scoreDelta: 2,
    })
  })

  it("voting.cast() returns not_found for non-existent target", async () => {
    const scope = createTestScope("vt_404")
    const student = await seedStudent({ scope, label: "a", name: "User Alpha" })

    const res1 = await voting.cast({
      student: { id: student.id, name: student.name },
      targetType: "question",
      targetId: "non-existent-question",
      value: 1,
    })
    expect(res1.ok).toBe(false)
    if (!res1.ok) {
      expect(res1.error.code).toBe("not_found")
      expect(res1.error.message).toBe("Question not found")
    }

    const res2 = await voting.cast({
      student: { id: student.id, name: student.name },
      targetType: "answer",
      targetId: "non-existent-answer",
      value: -1,
    })
    expect(res2.ok).toBe(false)
    if (!res2.ok) {
      expect(res2.error.code).toBe("not_found")
      expect(res2.error.message).toBe("Answer not found")
    }
  })

  it("voting.cast() handles Question Vote lifecycle: upvote, toggle off, downvote, and reversal", async () => {
    const scope = createTestScope("vt_q_lifecycle")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "VT" })
    const student = await seedStudent({ scope, label: "a", name: "User Alpha" })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: student.id,
      title: "Domain Voting Question?",
      body: "Does domain voting work at the seam?",
    })
    registerTargetVotesCleanup(seededQ.id)

    // 1. Initial upvote (+1)
    const upRes = await voting.cast({
      student: { id: student.id, name: student.name },
      targetType: "question",
      targetId: seededQ.id,
      value: 1,
    })
    expect(upRes.ok).toBe(true)
    if (upRes.ok) {
      expect(upRes.data.score).toBe(1)
      expect(upRes.data.studentVote).toBe(1)
    }

    const [q1] = await db
      .select({ voteScore: question.voteScore })
      .from(question)
      .where(eq(question.id, seededQ.id))
    expect(q1?.voteScore).toBe(1)

    // 2. Toggle off (+1 again)
    const toggleRes = await voting.cast({
      student: { id: student.id, name: student.name },
      targetType: "question",
      targetId: seededQ.id,
      value: 1,
    })
    expect(toggleRes.ok).toBe(true)
    if (toggleRes.ok) {
      expect(toggleRes.data.score).toBe(0)
      expect(toggleRes.data.studentVote).toBeNull()
    }

    const [q2] = await db
      .select({ voteScore: question.voteScore })
      .from(question)
      .where(eq(question.id, seededQ.id))
    expect(q2?.voteScore).toBe(0)

    // 3. Downvote (-1)
    const downRes = await voting.cast({
      student: { id: student.id, name: student.name },
      targetType: "question",
      targetId: seededQ.id,
      value: -1,
    })
    expect(downRes.ok).toBe(true)
    if (downRes.ok) {
      expect(downRes.data.score).toBe(-1)
      expect(downRes.data.studentVote).toBe(-1)
    }

    // 4. Direction reversal (-1 to +1)
    const switchRes = await voting.cast({
      student: { id: student.id, name: student.name },
      targetType: "question",
      targetId: seededQ.id,
      value: 1,
    })
    expect(switchRes.ok).toBe(true)
    if (switchRes.ok) {
      expect(switchRes.data.score).toBe(1)
      expect(switchRes.data.studentVote).toBe(1)
    }
  })

  it("voting.cast() supports voting on Answers", async () => {
    const scope = createTestScope("vt_ans_lifecycle")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "VT" })
    const author = await seedStudent({ scope, label: "a", name: "User Alpha" })
    const respondent = await seedStudent({
      scope,
      label: "b",
      name: "User Beta",
    })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.id,
    })
    const seededA = await seedAnswer({
      scope,
      questionId: seededQ.id,
      userId: respondent.id,
      body: "Yes, via voting.cast() directly.",
    })

    const upRes = await voting.cast({
      student: { id: author.id, name: author.name },
      targetType: "answer",
      targetId: seededA.id,
      value: 1,
    })
    expect(upRes.ok).toBe(true)
    if (upRes.ok) {
      expect(upRes.data.score).toBe(1)
      expect(upRes.data.studentVote).toBe(1)
    }

    const downRes = await voting.cast({
      student: { id: author.id, name: author.name },
      targetType: "answer",
      targetId: seededA.id,
      value: -1,
    })
    expect(downRes.ok).toBe(true)
    if (downRes.ok) {
      expect(downRes.data.score).toBe(-1)
      expect(downRes.data.studentVote).toBe(-1)
    }

    const toggleRes = await voting.cast({
      student: { id: author.id, name: author.name },
      targetType: "answer",
      targetId: seededA.id,
      value: -1,
    })
    expect(toggleRes.ok).toBe(true)
    if (toggleRes.ok) {
      expect(toggleRes.data.score).toBe(0)
      expect(toggleRes.data.studentVote).toBeNull()
    }
  })

  it("voting.cast() serializes concurrent Votes from multiple Students without score drift", async () => {
    const scope = createTestScope("vt_conc_multi")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "VT" })
    const author = await seedStudent({ scope, label: "author" })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.id,
    })
    registerTargetVotesCleanup(seededQ.id)

    const values: Array<1 | -1> = [1, 1, -1, 1] // Expected net sum = 2
    const voters = await Promise.all(
      values.map((_, i) =>
        seedStudent({
          scope,
          label: `conc_${i}`,
          name: `Concurrent Student ${i}`,
        })
      )
    )

    const results = await Promise.all(
      voters.map((u, i) =>
        voting.cast({
          student: { id: u.id, name: u.name },
          targetType: "question",
          targetId: seededQ.id,
          value: values[i]!,
        })
      )
    )

    for (const res of results) {
      expect(res.ok).toBe(true)
    }

    const [qRow] = await db
      .select({ voteScore: question.voteScore })
      .from(question)
      .where(eq(question.id, seededQ.id))
    expect(qRow?.voteScore).toBe(2)

    const cleanupResults = await Promise.all(
      voters.map((u, i) =>
        voting.cast({
          student: { id: u.id, name: u.name },
          targetType: "question",
          targetId: seededQ.id,
          value: values[i]!,
        })
      )
    )

    for (const res of cleanupResults) {
      expect(res.ok).toBe(true)
    }

    const [qRowAfter] = await db
      .select({ voteScore: question.voteScore })
      .from(question)
      .where(eq(question.id, seededQ.id))
    expect(qRowAfter?.voteScore).toBe(0)
  })

  it("voting.cast() handles concurrent rapid Vote bursts from the same Student without score drift", async () => {
    const scope = createTestScope("vt_conc_burst")
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "VT" })
    const student = await seedStudent({ scope, label: "burst" })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: student.id,
    })
    registerTargetVotesCleanup(seededQ.id)

    const burstValues: Array<1 | -1> = [1, 1, -1, 1, -1, 1, 1, -1]
    const results = await Promise.all(
      burstValues.map((value) =>
        voting.cast({
          student: { id: student.id, name: student.name },
          targetType: "question",
          targetId: seededQ.id,
          value,
        })
      )
    )

    for (const res of results) {
      expect(res.ok).toBe(true)
    }

    const voteRows = await db
      .select({ value: vote.value })
      .from(vote)
      .where(
        and(eq(vote.targetType, "question"), eq(vote.targetId, seededQ.id))
      )
    const [qRow] = await db
      .select({ voteScore: question.voteScore })
      .from(question)
      .where(eq(question.id, seededQ.id))

    const expectedScore = voteRows.reduce((sum, row) => sum + row.value, 0)
    expect(voteRows.length).toBeLessThanOrEqual(1)
    expect(qRow?.voteScore).toBe(expectedScore)
  })
})
