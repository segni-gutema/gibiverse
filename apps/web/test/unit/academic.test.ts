import { expect, test } from "vitest"
import { filterCoursesByUniversity } from "../../lib/course-filters.js"
import {
  filterCoursesByDepartment,
  groupCoursesByDepartment,
} from "../../app/courses/presentation.js"
import { SAMPLE_COURSES, SAMPLE_DEPARTMENTS } from "../fixtures.js"

test("filterCoursesByUniversity returns only courses for the selected university", () => {
  const filtered = filterCoursesByUniversity(SAMPLE_COURSES, "uni_aau")
  expect(filtered.map((c) => c.code).sort()).toEqual([
    "CS101",
    "CS201",
    "MATH101",
  ])
})

test("filterCoursesByUniversity returns empty list when no university is selected", () => {
  expect(filterCoursesByUniversity(SAMPLE_COURSES, null)).toEqual([])
  expect(filterCoursesByUniversity(SAMPLE_COURSES, undefined)).toEqual([])
})

test("filterCoursesByDepartment returns only courses for the selected department", () => {
  const filtered = filterCoursesByDepartment(SAMPLE_COURSES, "dept_cs")
  expect(filtered.map((c) => c.code).sort()).toEqual(["CS101", "CS201"])
})

test("filterCoursesByDepartment returns empty list when no department is selected", () => {
  expect(filterCoursesByDepartment(SAMPLE_COURSES, null)).toEqual([])
  expect(filterCoursesByDepartment(SAMPLE_COURSES, undefined)).toEqual([])
})

test("groupCoursesByDepartment nests sorted courses under each department", () => {
  const grouped = groupCoursesByDepartment(
    SAMPLE_DEPARTMENTS.slice(0, 2),
    SAMPLE_COURSES.filter((c) => c.universityId === "uni_aau")
  )
  expect(grouped[0]?.name).toBe("Computer Science")
  expect(grouped[0]?.courses.map((c) => c.code)).toEqual(["CS101", "CS201"])
  expect(grouped[1]?.courses.map((c) => c.code)).toEqual(["MATH101"])
})
