import test, { after, before } from "node:test"
import assert from "node:assert/strict"
import { eq } from "drizzle-orm"
import db from "../src/db/index.js"
import { courseMaterial } from "../src/db/schema/course-material.js"
import { question } from "../src/db/schema/question.js"
import { vote } from "../src/db/schema/vote.js"
import { createSearch } from "../src/modules/search/index.js"
import {
  createTestScope,
  seedAcademicHierarchy,
  seedStudent,
  type SeededAcademicHierarchy,
  type SeededStudent,
} from "./fixtures.js"

const scope = createTestScope("srchmod")
const suffix = scope.suffix
let academic: SeededAcademicHierarchy
let seededStudent: SeededStudent
let courseId: string
let studentId: string
let student: { id: string; name: string }
const materialId = scope.id("mat")
const questionId = scope.id("q")
const voteId = scope.id("v")

const search = createSearch({ db })

before(async () => {
  academic = await seedAcademicHierarchy({
    scope,
    universityName: `Search Mod Uni ${suffix}`,
    departmentName: `Search Mod Dept ${suffix}`,
    courseName: `Compilers ${suffix}`,
    courseCodeTag: "SM",
  })
  courseId = academic.courseId
  seededStudent = await seedStudent({
    scope,
    label: "srchmod",
    name: "Search Student",
  })
  studentId = seededStudent.id
  student = { id: seededStudent.id, name: seededStudent.name }
  await db.insert(courseMaterial).values({
    id: materialId,
    title: `Lexical Analysis ${suffix}`,
    courseMaterialType: "slides",
    academicPeriod: "2026/2027 semester 1",
    filePath: `course-materials/${materialId}/slides.pdf`,
    fileName: "slides.pdf",
    fileSize: 2048,
    mimeType: "application/pdf",
    courseId,
    userId: studentId,
  })
  await db.insert(question).values({
    id: questionId,
    title: `LR Parser Question ${suffix}`,
    body: "How does shift-reduce parsing work?",
    courseId,
    userId: studentId,
    voteScore: 1,
  })
  await db.insert(vote).values({
    id: voteId,
    userId: studentId,
    targetType: "question",
    targetId: questionId,
    value: 1,
  })
})

after(async () => {
  await db.delete(vote).where(eq(vote.id, voteId))
  await db.delete(question).where(eq(question.id, questionId))
  await db.delete(courseMaterial).where(eq(courseMaterial.id, materialId))
  await seededStudent.cleanup()
  await academic.cleanup()
})

test("searchMaterials finds matching course materials", async () => {
  const res = await search.searchMaterials({
    query: `Lexical Analysis ${suffix}`,
  })
  assert.equal(res.ok, true)
  if (!res.ok) return
  assert.equal(res.data.length, 1)
  assert.equal(res.data[0]?.id, materialId)
})

test("searchQuestions enriches studentVote for authenticated student and null for guest", async () => {
  const authRes = await search.searchQuestions({
    query: `LR Parser Question ${suffix}`,
    student,
  })
  assert.equal(authRes.ok, true)
  if (!authRes.ok) return
  assert.equal(authRes.data.length, 1)
  assert.equal(authRes.data[0]?.studentVote, 1)

  const guestRes = await search.searchQuestions({
    query: `LR Parser Question ${suffix}`,
    student: null,
  })
  assert.equal(guestRes.ok, true)
  if (!guestRes.ok) return
  assert.equal(guestRes.data.length, 1)
  assert.equal(guestRes.data[0]?.studentVote, null)
})

test("searchCourses returns matching courses with counts", async () => {
  const res = await search.searchCourses({
    query: `Compilers ${suffix}`,
  })
  assert.equal(res.ok, true)
  if (!res.ok) return
  assert.equal(res.data.length, 1)
  assert.equal(res.data[0]?.id, courseId)
  assert.equal(res.data[0]?.materialsCount, 1)
  assert.equal(res.data[0]?.questionsCount, 1)
})

test("searchAll returns empty payload for blank query", async () => {
  const res = await search.searchAll({
    query: "   ",
    type: "all",
    student: null,
  })
  assert.equal(res.ok, true)
  if (!res.ok) return
  assert.deepEqual(res.data.counts, {
    all: 0,
    courseMaterials: 0,
    questions: 0,
    courses: 0,
  })
  assert.equal(res.data.courseMaterials.length, 0)
  assert.equal(res.data.questions.length, 0)
  assert.equal(res.data.courses.length, 0)
})

test("searchAll aggregates counts and previews across all entities", async () => {
  const res = await search.searchAll({
    query: academic.courseCode,
    type: "all",
    student,
  })
  assert.equal(res.ok, true)
  if (!res.ok) return
  assert.equal(res.data.counts.courseMaterials, 1)
  assert.equal(res.data.counts.questions, 1)
  assert.equal(res.data.counts.courses, 1)
  assert.equal(res.data.counts.all, 3)
  assert.equal(res.data.questions[0]?.studentVote, 1)
})
