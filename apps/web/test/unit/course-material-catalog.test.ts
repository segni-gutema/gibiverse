import { expect, test } from "vitest"
import {
  buildCourseMaterialsQuery,
  catalogEmptyState,
  formatAcademicPeriod,
  formatRelativeUploadDate,
  parseCourseMaterialSearchParams,
  type CourseMaterialFilters,
} from "../../app/course-materials/presentation.js"

test("formatAcademicPeriod renders formatted academic period label", () => {
  expect(formatAcademicPeriod("2024/2025 semester 1")).toBe(
    "2024/2025 Semester 1"
  )
  expect(formatAcademicPeriod("2023/2024 semester 2")).toBe(
    "2023/2024 Semester 2"
  )
  expect(formatAcademicPeriod("2025/2026 summer")).toBe("2025/2026 Summer")
})

test("formatRelativeUploadDate uses relative phrasing from a fixed now", () => {
  const now = new Date("2026-11-11T12:00:00.000Z")
  expect(formatRelativeUploadDate("2026-11-11T11:00:00.000Z", now)).toBe(
    "1 hour ago"
  )
  expect(formatRelativeUploadDate("2026-11-10T12:00:00.000Z", now)).toBe(
    "1 day ago"
  )
  expect(formatRelativeUploadDate("2026-11-04T12:00:00.000Z", now)).toBe(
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
  expect(state.title).toMatch(/no course materials/i)
  expect(state.description).toMatch(/clear|adjust|filters/i)
})

test("catalogEmptyState prompts upload when catalog is empty without filters", () => {
  const filters: CourseMaterialFilters = {
    courseMaterialType: null,
    universityId: null,
    courseId: null,
  }
  const state = catalogEmptyState(filters)
  expect(state.title).toMatch(/no course materials/i)
  expect(state.description).toMatch(/upload/i)
})

test("buildCourseMaterialsQuery encodes active catalog filters and non-default sort", () => {
  expect(
    buildCourseMaterialsQuery({
      courseMaterialType: null,
      universityId: null,
      courseId: null,
      sort: "newest",
    })
  ).toBe("/api/course-materials")
  expect(
    buildCourseMaterialsQuery({
      courseMaterialType: "exam",
      universityId: "uni_1",
      courseId: "course_1",
      sort: "oldest",
    })
  ).toBe(
    "/api/course-materials?courseMaterialType=exam&universityId=uni_1&courseId=course_1&sort=oldest"
  )
})

test("parseCourseMaterialSearchParams initializes filters safely from URL params", () => {
  expect(
    parseCourseMaterialSearchParams({
      courseMaterialType: "notes",
      universityId: "uni_1",
      courseId: "course_1",
      sort: "oldest",
    })
  ).toEqual({
    courseMaterialType: "notes",
    universityId: "uni_1",
    departmentId: null,
    courseId: "course_1",
    sort: "oldest",
  })
  expect(
    parseCourseMaterialSearchParams({
      courseMaterialType: "bad-type",
      sort: "popular",
    })
  ).toEqual({
    courseMaterialType: null,
    universityId: null,
    departmentId: null,
    courseId: null,
    sort: "newest",
  })
})
