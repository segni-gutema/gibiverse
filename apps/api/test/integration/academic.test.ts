import { describe, expect, it } from "vitest"
import { app } from "../../src/app.js"
import db from "../../src/db/index.js"
import { course, department } from "../../src/db/schema/academic.js"
import { createTestScope, seedAcademicHierarchy } from "./fixtures.js"

function pgErrorMessage(err: unknown): string {
  if (!(err instanceof Error)) return String(err)
  const cause = (err as Error & { cause?: unknown }).cause
  if (cause instanceof Error) return `${err.message}\n${cause.message}`
  return err.message
}

describe("Academic API integration", () => {
  it("GET /api/universities lists universities", async () => {
    const scope = createTestScope("acad_unis")
    const hierarchy = await seedAcademicHierarchy({
      scope,
      universityName: `Test University ${scope.suffix}`,
    })

    const res = await app.request("/api/universities")
    expect(res.status).toBe(200)
    const body = (await res.json()) as Array<{ id: string; name: string }>
    expect(Array.isArray(body)).toBe(true)
    const match = body.find((u) => u.id === hierarchy.universityId)
    expect(match).toBeDefined()
    expect(match?.name).toBe(`Test University ${scope.suffix}`)
  })

  it("GET /api/departments filters by universityId", async () => {
    const scopeA = createTestScope("acad_dept_a")
    const scopeB = createTestScope("acad_dept_b")
    const hierarchyA = await seedAcademicHierarchy({ scope: scopeA })
    const hierarchyB = await seedAcademicHierarchy({ scope: scopeB })

    const res = await app.request(
      `/api/departments?universityId=${hierarchyA.universityId}`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as Array<{
      id: string
      name: string
      universityId: string
    }>
    expect(body.some((d) => d.id === hierarchyA.departmentId)).toBe(true)
    expect(body.every((d) => d.universityId === hierarchyA.universityId)).toBe(
      true
    )
    expect(body.some((d) => d.id === hierarchyB.departmentId)).toBe(false)
  })

  it("GET /api/courses filters by departmentId and universityId", async () => {
    const scopeA = createTestScope("acad_crs_a")
    const scopeB = createTestScope("acad_crs_b")
    const hierarchyA = await seedAcademicHierarchy({
      scope: scopeA,
      courseName: "Data Structures",
      courseCodeTag: "CS",
    })
    const hierarchyB = await seedAcademicHierarchy({
      scope: scopeB,
      courseName: "Calculus I",
      courseCodeTag: "MA",
    })

    const deptRes = await app.request(
      `/api/courses?departmentId=${hierarchyA.departmentId}`
    )
    expect(deptRes.status).toBe(200)
    const deptBody = (
      (await deptRes.json()) as {
        items: Array<{
          id: string
          name: string
          code: string
          universityId: string
          departmentId: string
        }>
      }
    ).items
    expect(
      deptBody.some(
        (c) => c.id === hierarchyA.courseId && c.code === hierarchyA.courseCode
      )
    ).toBe(true)
    expect(
      deptBody.every((c) => c.departmentId === hierarchyA.departmentId)
    ).toBe(true)
    expect(deptBody.some((c) => c.id === hierarchyB.courseId)).toBe(false)

    const uniRes = await app.request(
      `/api/courses?universityId=${hierarchyA.universityId}`
    )
    expect(uniRes.status).toBe(200)
    const uniBody = (
      (await uniRes.json()) as {
        items: Array<{
          id: string
          name: string
          code: string
          universityId: string
          departmentId: string
        }>
      }
    ).items
    expect(
      uniBody.some(
        (c) => c.id === hierarchyA.courseId && c.code === hierarchyA.courseCode
      )
    ).toBe(true)
    expect(
      uniBody.every((c) => c.universityId === hierarchyA.universityId)
    ).toBe(true)
    expect(uniBody.some((c) => c.id === hierarchyB.courseId)).toBe(false)
  })

  it("GET /api/departments and /api/courses return consistent 400 on invalid query", async () => {
    const scope = createTestScope("acad_invalid")
    const deptRes = await app.request(
      `/api/departments?universityId=${scope.id("u1")}&universityId=${scope.id("u2")}`
    )
    expect(deptRes.status).toBe(400)
    const deptErr = (await deptRes.json()) as { error: string }
    expect(typeof deptErr.error).toBe("string")
    expect(deptErr.error.length).toBeGreaterThan(0)

    const courseRes = await app.request(
      `/api/courses?departmentId=${scope.id("d1")}&departmentId=${scope.id("d2")}`
    )
    expect(courseRes.status).toBe(400)
    const courseErr = (await courseRes.json()) as { error: string }
    expect(typeof courseErr.error).toBe("string")
    expect(courseErr.error.length).toBeGreaterThan(0)
  })

  it("course code must be unique", async () => {
    const scope = createTestScope("acad_dup_code")
    const hierarchy = await seedAcademicHierarchy({ scope })

    await expect(
      db.insert(course).values({
        id: scope.id("dup_course"),
        name: "Duplicate Code Course",
        code: hierarchy.courseCode,
        universityId: hierarchy.universityId,
        departmentId: hierarchy.departmentId,
      })
    ).rejects.toSatisfy((err: unknown) =>
      /unique|duplicate/i.test(pgErrorMessage(err))
    )
  })

  it("department requires a valid university foreign key", async () => {
    const scope = createTestScope("acad_dept_fk")

    await expect(
      db.insert(department).values({
        id: scope.id("dept_orphan"),
        name: "Orphan Department",
        universityId: scope.id("missing_uni"),
      })
    ).rejects.toSatisfy((err: unknown) =>
      /foreign key|violates/i.test(pgErrorMessage(err))
    )
  })

  it("course requires a valid university foreign key", async () => {
    const scope = createTestScope("acad_crs_uni_fk")
    const hierarchy = await seedAcademicHierarchy({ scope })

    await expect(
      db.insert(course).values({
        id: scope.id("course_uni_orphan"),
        name: "Orphan Course Uni",
        code: scope.code("OU"),
        universityId: scope.id("missing_uni"),
        departmentId: hierarchy.departmentId,
      })
    ).rejects.toSatisfy((err: unknown) =>
      /foreign key|violates/i.test(pgErrorMessage(err))
    )
  })

  it("course requires a valid department foreign key", async () => {
    const scope = createTestScope("acad_crs_dept_fk")
    const hierarchy = await seedAcademicHierarchy({ scope })

    await expect(
      db.insert(course).values({
        id: scope.id("course_orphan"),
        name: "Orphan Course",
        code: scope.code("OR"),
        universityId: hierarchy.universityId,
        departmentId: scope.id("missing_dept"),
      })
    ).rejects.toSatisfy((err: unknown) =>
      /foreign key|violates/i.test(pgErrorMessage(err))
    )
  })
})
