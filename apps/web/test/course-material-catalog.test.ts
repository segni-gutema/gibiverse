import test from "node:test"
import assert from "node:assert/strict"
import * as React from "react"
import {
  buildCourseMaterialsQuery,
  catalogEmptyState,
  formatAcademicPeriod,
  formatRelativeUploadDate,
  type CourseMaterialFilters,
} from "../app/course-materials/presentation.js"
import { CourseMaterialCatalogClient } from "../app/course-materials/course-material-catalog-client.js"
import { setupDom } from "./dom.js"

test("formatAcademicPeriod renders formatted academic period label", () => {
  assert.strictEqual(
    formatAcademicPeriod("2024/2025 semester 1"),
    "2024/2025 Semester 1"
  )
  assert.strictEqual(
    formatAcademicPeriod("2023/2024 semester 2"),
    "2023/2024 Semester 2"
  )
  assert.strictEqual(
    formatAcademicPeriod("2025/2026 summer"),
    "2025/2026 Summer"
  )
})

test("formatRelativeUploadDate uses relative phrasing from a fixed now", () => {
  const now = new Date("2026-11-11T12:00:00.000Z")
  assert.strictEqual(
    formatRelativeUploadDate("2026-11-11T11:00:00.000Z", now),
    "1 hour ago"
  )
  assert.strictEqual(
    formatRelativeUploadDate("2026-11-10T12:00:00.000Z", now),
    "1 day ago"
  )
  assert.strictEqual(
    formatRelativeUploadDate("2026-11-04T12:00:00.000Z", now),
    "7 days ago"
  )
})

test("catalogEmptyState guides clearing filters when filters are active", () => {
  const filters: CourseMaterialFilters = {
    courseMaterialType: "exam",
    universityId: null,
    courseId: null,
  }
  const state = catalogEmptyState(filters)
  assert.match(state.title, /no course materials/i)
  assert.match(state.description, /clear|adjust|filters/i)
})

test("catalogEmptyState prompts upload when catalog is empty without filters", () => {
  const filters: CourseMaterialFilters = {
    courseMaterialType: null,
    universityId: null,
    courseId: null,
  }
  const state = catalogEmptyState(filters)
  assert.match(state.title, /no course materials/i)
  assert.match(state.description, /upload/i)
})

test("buildCourseMaterialsQuery encodes active catalog filters", () => {
  assert.strictEqual(
    buildCourseMaterialsQuery({
      courseMaterialType: null,
      universityId: null,
      courseId: null,
    }),
    "/api/course-materials"
  )
  assert.strictEqual(
    buildCourseMaterialsQuery({
      courseMaterialType: "exam",
      universityId: "uni_1",
      courseId: "course_1",
    }),
    "/api/course-materials?courseMaterialType=exam&universityId=uni_1&courseId=course_1"
  )
})

test("CourseMaterialCatalogClient renders each item's own universityName across multiple universities", async () => {
  const dom = setupDom()
  const prevSelf = (globalThis as { self?: unknown }).self
  ;(globalThis as { self?: unknown }).self = dom.window
  try {
    await dom.render(
      React.createElement(CourseMaterialCatalogClient, {
        universities: [
          { id: "u-aau", name: "Addis Ababa University" },
          { id: "u-astu", name: "Adama Science and Technology University" },
        ],
        courses: [
          {
            id: "c-1",
            code: "CS201",
            name: "Data Structures",
            universityId: "u-aau",
            departmentId: "d-cs",
          },
          {
            id: "c-2",
            code: "SE301",
            name: "Software Architecture",
            universityId: "u-astu",
            departmentId: "d-se",
          },
        ],
        initialCourseMaterials: [
          {
            id: "cm-aau",
            title: "AAU Midterm Exam",
            courseMaterialType: "exam",
            academicPeriod: "2024/2025 semester 1",
            createdAt: "2026-11-10T12:00:00.000Z",
            courseId: "c-1",
            courseCode: "CS201",
            courseName: "Data Structures",
            universityId: "u-aau",
            universityName: "Addis Ababa University",
            departmentId: "d-cs",
          },
          {
            id: "cm-astu",
            title: "ASTU Architecture Notes",
            courseMaterialType: "notes",
            academicPeriod: "2024/2025 semester 2",
            createdAt: "2026-11-11T12:00:00.000Z",
            courseId: "c-2",
            courseCode: "SE301",
            courseName: "Software Architecture",
            universityId: "u-astu",
            universityName: "Adama Science and Technology University",
            departmentId: "d-se",
          },
        ],
      })
    )

    const aauCard = dom.document.querySelector(
      '[data-testid="course-material-card-cm-aau"]'
    )
    const astuCard = dom.document.querySelector(
      '[data-testid="course-material-card-cm-astu"]'
    )

    assert.ok(aauCard, "AAU card should render")
    assert.ok(astuCard, "ASTU card should render")
    assert.match(aauCard.textContent ?? "", /Addis Ababa University/)
    assert.doesNotMatch(
      aauCard.textContent ?? "",
      /Adama Science and Technology University/
    )
    assert.match(
      astuCard.textContent ?? "",
      /Adama Science and Technology University/
    )
    assert.doesNotMatch(astuCard.textContent ?? "", /Addis Ababa University/)
  } finally {
    ;(globalThis as { self?: unknown }).self = prevSelf
    await dom.cleanup()
  }
})
