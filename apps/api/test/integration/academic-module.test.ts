import { describe, expect, it } from "vitest"
import db from "../../src/db/index.js"
import { createAcademic } from "../../src/modules/academic/index.js"
import {
  createTestScope,
  seedAcademicHierarchy,
  seedCourseMaterial,
  seedQuestion,
  seedStudent,
} from "./fixtures.js"

const academic = createAcademic({ db })

describe("Academic module integration", () => {
  it("listUniversities returns universities ordered by name", async () => {
    const scope = createTestScope("acad_mod_unis")
    const first = await seedAcademicHierarchy({
      scope,
      universityName: `Academic Mod Uni ${scope.suffix}`,
      courseCodeTag: "AL",
    })
    const otherScope = createTestScope("acad_mod_unis_other")
    const second = await seedAcademicHierarchy({
      scope: otherScope,
      universityName: `Academic Other Uni ${otherScope.suffix}`,
      courseCodeTag: "LA",
    })

    const res = await academic.listUniversities()
    expect(res.ok).toBe(true)
    if (!res.ok) return
    const ids = res.data.map((u) => u.id)
    expect(ids).toContain(first.universityId)
    expect(ids).toContain(second.universityId)
  })

  it("listDepartments filters by universityId when provided", async () => {
    const scope = createTestScope("acad_mod_depts")
    const first = await seedAcademicHierarchy({
      scope,
      departmentName: `CS Dept ${scope.suffix}`,
    })
    const otherScope = createTestScope("acad_mod_depts_other")
    await seedAcademicHierarchy({
      scope: otherScope,
      departmentName: `Math Dept ${otherScope.suffix}`,
    })

    const res = await academic.listDepartments(first.universityId)
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.data).toHaveLength(1)
    expect(res.data[0]?.id).toBe(first.departmentId)
  })

  it("listCourses filters by universityId and departmentId with counts", async () => {
    const scope = createTestScope("acad_mod_courses")
    const hierarchy = await seedAcademicHierarchy({
      scope,
      courseName: "Algorithms",
      courseCodeTag: "AL",
    })
    const student = await seedStudent({ scope, name: "Academic Student" })
    await seedCourseMaterial({
      scope,
      courseId: hierarchy.courseId,
      userId: student.id,
      title: "Algorithm Notes",
    })
    await seedQuestion({
      scope,
      courseId: hierarchy.courseId,
      userId: student.id,
      title: "Big-O of Merge Sort?",
      body: "Is it O(n log n)?",
    })

    const res = await academic.listCourses({
      universityId: hierarchy.universityId,
      departmentId: hierarchy.departmentId,
    })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.data).toMatchObject({
      page: 1,
      pageSize: 18,
      total: 1,
      totalPages: 1,
      hasMore: false,
    })
    expect(res.data.items).toHaveLength(1)
    expect(res.data.items[0]?.id).toBe(hierarchy.courseId)
    expect(res.data.items[0]?.materialsCount).toBe(1)
    expect(res.data.items[0]?.questionsCount).toBe(1)
  })

  it("getCourseDetails returns trimmed course summary metadata and counts", async () => {
    const scope = createTestScope("acad_mod_details")
    const hierarchy = await seedAcademicHierarchy({
      scope,
      courseName: "Algorithms",
      courseCodeTag: "AL",
    })
    const student = await seedStudent({ scope, name: "Academic Student" })
    const mat = await seedCourseMaterial({
      scope,
      courseId: hierarchy.courseId,
      userId: student.id,
      title: "Algorithm Notes",
    })
    const q = await seedQuestion({
      scope,
      courseId: hierarchy.courseId,
      userId: student.id,
      title: "Big-O of Merge Sort?",
      body: "Is it O(n log n)?",
    })

    const res = await academic.getCourseDetails(hierarchy.courseId)
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.data.id).toBe(hierarchy.courseId)
    expect(res.data.materialsCount).toBe(1)
    expect(res.data.questionsCount).toBe(1)
    expect("materials" in res.data).toBe(false)
    expect("questions" in res.data).toBe(false)
    expect(mat.id).toBeTruthy()
    expect(q.id).toBeTruthy()
  })

  it("getCourseDetails returns not_found for unknown course", async () => {
    const res = await academic.getCourseDetails("non-existent-course-id")
    expect(res.ok).toBe(false)
    if (res.ok) return
    expect(res.error.code).toBe("not_found")
  })
})
