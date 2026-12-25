import { describe, expect, it } from "vitest"
import db from "../../src/db/index.js"
import { createOverview } from "../../src/modules/overview/index.js"
import {
  createTestScope,
  seedCourse,
  seedCourseMaterial,
  seedDepartment,
  seedQuestion,
  seedStudent,
  seedUniversity,
} from "./fixtures.js"

const overview = createOverview({ db })

describe("Overview module integration", () => {
  it("getStats returns aggregate counts and recent materials and questions", async () => {
    const scope = createTestScope("ov_mod")
    const uni = await seedUniversity({
      scope,
      name: `Overview Mod Uni ${scope.suffix}`,
    })
    const dept = await seedDepartment({
      scope,
      universityId: uni.id,
      name: `Overview Mod Dept ${scope.suffix}`,
    })
    const activeCourse = await seedCourse({
      scope,
      label: "active",
      universityId: uni.id,
      departmentId: dept.id,
      name: "Active Overview Course",
      codeTag: "OVA",
    })
    await seedCourse({
      scope,
      label: "inactive",
      universityId: uni.id,
      departmentId: dept.id,
      name: "Inactive Overview Course",
      codeTag: "OVI",
    })
    const student = await seedStudent({
      scope,
      name: "Overview Student",
    })
    const mat = await seedCourseMaterial({
      scope,
      courseId: activeCourse.id,
      userId: student.id,
      title: `Overview Material ${scope.suffix}`,
      fileSize: 512,
    })
    const q = await seedQuestion({
      scope,
      courseId: activeCourse.id,
      userId: student.id,
      title: `Overview Question ${scope.suffix}`,
      body: "How does overview stats work?",
      answerCount: 100,
      createdAt: new Date(Date.now() + 60_000),
    })

    const res = await overview.getStats()
    expect(res.ok).toBe(true)
    if (!res.ok) return

    expect(res.data.stats.totalCourseMaterials).toBeGreaterThanOrEqual(1)
    expect(res.data.stats.totalQuestions).toBeGreaterThanOrEqual(1)
    expect(res.data.stats.activeCourses).toBeGreaterThanOrEqual(1)
    expect(res.data.recentCourseMaterials.length).toBeLessThanOrEqual(6)
    expect(res.data.recentQuestions.length).toBeLessThanOrEqual(6)

    const foundMaterial = res.data.recentCourseMaterials.find(
      (m) => m.id === mat.id
    )
    expect(foundMaterial).toBeDefined()
    expect(foundMaterial?.title).toBe(`Overview Material ${scope.suffix}`)

    const foundQuestion = res.data.recentQuestions.find((x) => x.id === q.id)
    expect(foundQuestion).toBeDefined()
    expect(foundQuestion?.title).toBe(`Overview Question ${scope.suffix}`)
  })
})
