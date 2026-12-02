import test, { after, before } from "node:test"
import assert from "node:assert/strict"
import { eq } from "drizzle-orm"
import { randomUUID } from "node:crypto"
import db from "../src/db/index.js"
import { question, answer } from "../src/db/schema/question.js"
import { vote } from "../src/db/schema/vote.js"
import {
  createVoting,
  calculateVoteTransition,
} from "../src/modules/voting/index.js"
import {
  createTestScope,
  seedAcademicHierarchy,
  seedStudent,
  type SeededAcademicHierarchy,
  type SeededStudent,
} from "./fixtures.js"

const scope = createTestScope("vt")
let academic: SeededAcademicHierarchy
let seededStudents: SeededStudent[] = []
let userA: { id: string; name: string }
let userB: { id: string; name: string }
let concurrentUsers: { id: string; name: string }[] = []

let testQuestionId: string
let testAnswerId: string

const voting = createVoting({ db })

before(async () => {
  academic = await seedAcademicHierarchy({
    scope,
    universityName: `Voting Domain Uni ${scope.suffix}`,
    departmentName: `Voting Domain Dept ${scope.suffix}`,
    courseName: "Voting Domain Course",
    courseCodeTag: "VT",
  })

  const seededA = await seedStudent({
    scope,
    label: "a",
    name: "User Alpha",
  })
  const seededB = await seedStudent({
    scope,
    label: "b",
    name: "User Beta",
  })
  const seededConcurrent = await Promise.all(
    Array.from({ length: 4 }, (_, i) =>
      seedStudent({
        scope,
        label: `conc_${i}`,
        name: `Concurrent User ${i}`,
      })
    )
  )
  seededStudents = [seededA, seededB, ...seededConcurrent]
  userA = { id: seededA.id, name: seededA.name }
  userB = { id: seededB.id, name: seededB.name }
  concurrentUsers = seededConcurrent.map((s) => ({ id: s.id, name: s.name }))

  // Insert test question
  testQuestionId = randomUUID()
  await db.insert(question).values({
    id: testQuestionId,
    title: "Domain Voting Question?",
    body: "Does domain voting work at the seam?",
    courseId: academic.courseId,
    userId: userA.id,
  })

  // Insert test answer
  testAnswerId = randomUUID()
  await db.insert(answer).values({
    id: testAnswerId,
    body: "Yes, via voting.cast() directly.",
    questionId: testQuestionId,
    userId: userB.id,
  })
})

after(async () => {
  await db.delete(vote).where(eq(vote.targetId, testQuestionId))
  await db.delete(vote).where(eq(vote.targetId, testAnswerId))
  await db.delete(answer).where(eq(answer.id, testAnswerId))
  await db.delete(question).where(eq(question.id, testQuestionId))
  await academic.cleanup()
  for (const s of seededStudents) {
    await s.cleanup()
  }
})

test("calculateVoteTransition computes pure transition states correctly", () => {
  // Fresh vote
  assert.deepStrictEqual(calculateVoteTransition(null, 1), {
    nextVote: 1,
    scoreDelta: 1,
  })
  assert.deepStrictEqual(calculateVoteTransition(null, -1), {
    nextVote: -1,
    scoreDelta: -1,
  })

  // Toggle off
  assert.deepStrictEqual(calculateVoteTransition(1, 1), {
    nextVote: null,
    scoreDelta: -1,
  })
  assert.deepStrictEqual(calculateVoteTransition(-1, -1), {
    nextVote: null,
    scoreDelta: 1,
  })

  // Switch direction
  assert.deepStrictEqual(calculateVoteTransition(1, -1), {
    nextVote: -1,
    scoreDelta: -2,
  })
  assert.deepStrictEqual(calculateVoteTransition(-1, 1), {
    nextVote: 1,
    scoreDelta: 2,
  })
})

test("voting.cast() returns not_found for non-existent target", async () => {
  const res1 = await voting.cast({
    student: userA,
    targetType: "question",
    targetId: "non-existent-question",
    value: 1,
  })
  assert.strictEqual(res1.ok, false)
  if (!res1.ok) {
    assert.strictEqual(res1.error.code, "not_found")
    assert.strictEqual(res1.error.message, "Question not found")
  }

  const res2 = await voting.cast({
    student: userA,
    targetType: "answer",
    targetId: "non-existent-answer",
    value: -1,
  })
  assert.strictEqual(res2.ok, false)
  if (!res2.ok) {
    assert.strictEqual(res2.error.code, "not_found")
    assert.strictEqual(res2.error.message, "Answer not found")
  }
})

test("voting.cast() handles question vote lifecycle: initial, toggle off, and switch", async () => {
  // 1. Initial Upvote (+1)
  const upRes = await voting.cast({
    student: userA,
    targetType: "question",
    targetId: testQuestionId,
    value: 1,
  })
  assert.strictEqual(upRes.ok, true)
  if (upRes.ok) {
    assert.strictEqual(upRes.data.score, 1)
    assert.strictEqual(upRes.data.studentVote, 1)
  }

  // Verify DB
  const [q1] = await db
    .select({ voteScore: question.voteScore })
    .from(question)
    .where(eq(question.id, testQuestionId))
  assert.ok(q1)
  assert.strictEqual(q1.voteScore, 1)

  // 2. Toggle Off: Re-clicking +1 removes vote
  const toggleRes = await voting.cast({
    student: userA,
    targetType: "question",
    targetId: testQuestionId,
    value: 1,
  })
  assert.strictEqual(toggleRes.ok, true)
  if (toggleRes.ok) {
    assert.strictEqual(toggleRes.data.score, 0)
    assert.strictEqual(toggleRes.data.studentVote, null)
  }

  const [q2] = await db
    .select({ voteScore: question.voteScore })
    .from(question)
    .where(eq(question.id, testQuestionId))
  assert.ok(q2)
  assert.strictEqual(q2.voteScore, 0)

  // 3. Downvote (-1)
  const downRes = await voting.cast({
    student: userA,
    targetType: "question",
    targetId: testQuestionId,
    value: -1,
  })
  assert.strictEqual(downRes.ok, true)
  if (downRes.ok) {
    assert.strictEqual(downRes.data.score, -1)
    assert.strictEqual(downRes.data.studentVote, -1)
  }

  // 4. Switch direction (-1 to +1)
  const switchRes = await voting.cast({
    student: userA,
    targetType: "question",
    targetId: testQuestionId,
    value: 1,
  })
  assert.strictEqual(switchRes.ok, true)
  if (switchRes.ok) {
    assert.strictEqual(switchRes.data.score, 1)
    assert.strictEqual(switchRes.data.studentVote, 1)
  }

  // Cleanup: toggle off
  await voting.cast({
    student: userA,
    targetType: "question",
    targetId: testQuestionId,
    value: 1,
  })
})

test("voting.cast() supports voting on answers", async () => {
  // Upvote answer
  const upRes = await voting.cast({
    student: userA,
    targetType: "answer",
    targetId: testAnswerId,
    value: 1,
  })
  assert.strictEqual(upRes.ok, true)
  if (upRes.ok) {
    assert.strictEqual(upRes.data.score, 1)
    assert.strictEqual(upRes.data.studentVote, 1)
  }

  // Switch to downvote
  const downRes = await voting.cast({
    student: userA,
    targetType: "answer",
    targetId: testAnswerId,
    value: -1,
  })
  assert.strictEqual(downRes.ok, true)
  if (downRes.ok) {
    assert.strictEqual(downRes.data.score, -1)
    assert.strictEqual(downRes.data.studentVote, -1)
  }

  // Toggle off
  const toggleRes = await voting.cast({
    student: userA,
    targetType: "answer",
    targetId: testAnswerId,
    value: -1,
  })
  assert.strictEqual(toggleRes.ok, true)
  if (toggleRes.ok) {
    assert.strictEqual(toggleRes.data.score, 0)
    assert.strictEqual(toggleRes.data.studentVote, null)
  }
})

test("voting.cast() serializes concurrent votes from multiple users without HTTP overhead", async () => {
  const values: (1 | -1)[] = [1, 1, -1, 1] // Expected net sum = 2

  const results = await Promise.all(
    concurrentUsers.map((u, i) =>
      voting.cast({
        student: u,
        targetType: "question",
        targetId: testQuestionId,
        value: values[i]!,
      })
    )
  )

  for (const res of results) {
    assert.strictEqual(res.ok, true)
  }

  // Verify DB question score is exactly 2
  const [qRow] = await db
    .select({ voteScore: question.voteScore })
    .from(question)
    .where(eq(question.id, testQuestionId))
  assert.ok(qRow)
  assert.strictEqual(qRow.voteScore, 2)

  // Concurrent toggle off for all 4 users
  const cleanupResults = await Promise.all(
    concurrentUsers.map((u, i) =>
      voting.cast({
        student: u,
        targetType: "question",
        targetId: testQuestionId,
        value: values[i]!,
      })
    )
  )

  for (const res of cleanupResults) {
    assert.strictEqual(res.ok, true)
  }

  const [qRowAfter] = await db
    .select({ voteScore: question.voteScore })
    .from(question)
    .where(eq(question.id, testQuestionId))
  assert.ok(qRowAfter)
  assert.strictEqual(qRowAfter.voteScore, 0)
})
