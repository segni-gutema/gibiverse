import { describe, expect, it } from "vitest"
import db from "../../src/db/index.js"
import { createSearch } from "../../src/modules/search/index.js"
import { seedVote } from "./course-material-helpers.js"
import {
  createTestScope,
  seedAcademicHierarchy,
  seedCourseMaterial,
  seedQuestion,
  seedStudent,
} from "./fixtures.js"

const search = createSearch({ db })

async function seedSearchModuleFixture(prefix: string) {
  const scope = createTestScope(prefix)
  const suffix = scope.suffix
  const academic = await seedAcademicHierarchy({
    scope,
    universityName: `Search Mod Uni ${suffix}`,
    departmentName: `Search Mod Dept ${suffix}`,
    courseName: `Compilers ${suffix}`,
    courseCodeTag: "SM",
  })
  const student = await seedStudent({
    scope,
    label: "srchmod",
    name: "Search Student",
  })
  const material = await seedCourseMaterial({
    scope,
    courseId: academic.courseId,
    userId: student.id,
    label: "mat",
    title: `Lexical Analysis ${suffix}`,
    courseMaterialType: "slides",
    academicPeriod: "2026/2027 semester 1",
    fileName: "slides.pdf",
    fileSize: 2048,
  })
  const q = await seedQuestion({
    scope,
    courseId: academic.courseId,
    userId: student.id,
    label: "q",
    title: `LR Parser Question ${suffix}`,
    body: "How does shift-reduce parsing work?",
    voteScore: 1,
  })
  await seedVote({
    scope,
    userId: student.id,
    targetType: "question",
    targetId: q.id,
    value: 1,
  })

  return { scope, suffix, academic, student, material, question: q }
}

describe("Search module integration", () => {
  it("searchMaterials finds matching Course Materials", async () => {
    const fx = await seedSearchModuleFixture("srchmod_mat")
    const res = await search.searchMaterials({
      query: `Lexical Analysis ${fx.suffix}`,
    })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.data).toHaveLength(1)
    expect(res.data[0]?.id).toBe(fx.material.id)
  })

  it("searchQuestions enriches studentVote for authenticated Student and null for guest", async () => {
    const fx = await seedSearchModuleFixture("srchmod_q")

    const authRes = await search.searchQuestions({
      query: `LR Parser Question ${fx.suffix}`,
      student: { id: fx.student.id, name: fx.student.name },
    })
    expect(authRes.ok).toBe(true)
    if (!authRes.ok) return
    expect(authRes.data).toHaveLength(1)
    expect(authRes.data[0]?.studentVote).toBe(1)

    const guestRes = await search.searchQuestions({
      query: `LR Parser Question ${fx.suffix}`,
      student: null,
    })
    expect(guestRes.ok).toBe(true)
    if (!guestRes.ok) return
    expect(guestRes.data).toHaveLength(1)
    expect(guestRes.data[0]?.studentVote).toBeNull()
  })

  it("searchCourses returns matching Courses with counts", async () => {
    const fx = await seedSearchModuleFixture("srchmod_crs")
    const res = await search.searchCourses({
      query: `Compilers ${fx.suffix}`,
    })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.data).toHaveLength(1)
    expect(res.data[0]?.id).toBe(fx.academic.courseId)
    expect(res.data[0]?.materialsCount).toBe(1)
    expect(res.data[0]?.questionsCount).toBe(1)
  })

  it("searchAll returns empty payload for blank query", async () => {
    const res = await search.searchAll({
      query: "   ",
      type: "all",
      student: null,
    })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.data.counts).toEqual({
      all: 0,
      courseMaterials: 0,
      questions: 0,
      courses: 0,
    })
    expect(res.data.courseMaterials).toHaveLength(0)
    expect(res.data.questions).toHaveLength(0)
    expect(res.data.courses).toHaveLength(0)
  })

  it("searchAll aggregates counts and previews across all entities", async () => {
    const fx = await seedSearchModuleFixture("srchmod_all")
    const res = await search.searchAll({
      query: fx.academic.courseCode,
      type: "all",
      student: { id: fx.student.id, name: fx.student.name },
    })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.data.counts.courseMaterials).toBe(1)
    expect(res.data.counts.questions).toBe(1)
    expect(res.data.counts.courses).toBe(1)
    expect(res.data.counts.all).toBe(3)
    expect(res.data.questions[0]?.studentVote).toBe(1)
  })
})
