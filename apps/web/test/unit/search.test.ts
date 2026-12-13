import { expect, test } from "vitest"
import {
  buildSearchPageUrl,
  buildSearchQuery,
  getSearchEmptyState,
  emptySearchResponse,
} from "../../app/search/presentation.js"

test("buildSearchQuery formats url and query params correctly", () => {
  expect(buildSearchQuery("")).toBe("/api/search")
  expect(buildSearchQuery("   ")).toBe("/api/search")
  expect(buildSearchQuery("cs101")).toBe("/api/search?q=cs101")
  expect(buildSearchQuery("quantum physics", "all")).toBe(
    "/api/search?q=quantum+physics"
  )
  expect(buildSearchQuery("algorithms", "course-materials")).toBe(
    "/api/search?q=algorithms&type=course-materials"
  )
  expect(buildSearchQuery("data structures", "questions")).toBe(
    "/api/search?q=data+structures&type=questions"
  )
  expect(buildSearchQuery("computer science", "courses")).toBe(
    "/api/search?q=computer+science&type=courses"
  )
  expect(
    buildSearchQuery("cs", "courses", { universityId: "u1", sort: "code-asc" })
  ).toBe("/api/search?q=cs&type=courses&universityId=u1&sort=code-asc")
})

test("buildSearchPageUrl formats frontend page routes without /api", () => {
  expect(buildSearchPageUrl("")).toBe("/search")
  expect(buildSearchPageUrl("   ")).toBe("/search")
  expect(buildSearchPageUrl("", "course-materials")).toBe(
    "/search?type=course-materials"
  )
  expect(buildSearchPageUrl("cs101")).toBe("/search?q=cs101")
  expect(buildSearchPageUrl("quantum physics", "all")).toBe(
    "/search?q=quantum+physics"
  )
  expect(buildSearchPageUrl("algorithms", "course-materials")).toBe(
    "/search?q=algorithms&type=course-materials"
  )
  expect(buildSearchPageUrl("algorithms", "courses")).toBe(
    "/search?q=algorithms&type=courses"
  )
  expect(
    buildSearchPageUrl("algorithms", "courses", { universityId: "u1" })
  ).toBe("/search?q=algorithms&type=courses&universityId=u1")
})

test("getSearchEmptyState handles empty and non-empty queries across tabs including courses and filters", () => {
  const initial = getSearchEmptyState("", "all")
  expect(initial.title).toBe("Search Gibiverse")
  expect(initial.description).toMatch(/course code/)

  const noMatchAll = getSearchEmptyState("xyz123", "all")
  expect(noMatchAll.title).toBe("No results found")
  expect(noMatchAll.description).toMatch(/xyz123/)

  const noMatchMaterials = getSearchEmptyState("xyz123", "course-materials")
  expect(noMatchMaterials.title).toBe("No course materials found")
  expect(noMatchMaterials.description).toMatch(/xyz123/)

  const noMatchQuestions = getSearchEmptyState("xyz123", "questions")
  expect(noMatchQuestions.title).toBe("No questions found")
  expect(noMatchQuestions.description).toMatch(/xyz123/)

  const noMatchCourses = getSearchEmptyState("xyz123", "courses")
  expect(noMatchCourses.title).toBe("No courses found")
  expect(noMatchCourses.description).toMatch(/xyz123/)

  const filteredMaterials = getSearchEmptyState(
    "xyz123",
    "course-materials",
    true
  )
  expect(filteredMaterials.title).toBe(
    "No course materials match these filters"
  )

  const filteredCourses = getSearchEmptyState("xyz123", "courses", true)
  expect(filteredCourses.title).toBe("No courses match these filters")
})

test("emptySearchResponse returns zeroed response with courses without network fetch for empty query", () => {
  const result = emptySearchResponse("course-materials")
  expect(result.query).toBe("")
  expect(result.type).toBe("course-materials")
  expect(result.counts).toEqual({
    all: 0,
    courseMaterials: 0,
    questions: 0,
    courses: 0,
  })
  expect(result.courseMaterials).toEqual([])
  expect(result.questions).toEqual([])
  expect(result.courses).toEqual([])

  const platformResult = emptySearchResponse("courses")
  expect(platformResult.query).toBe("")
  expect(platformResult.type).toBe("courses")
  expect(platformResult.counts).toEqual({
    all: 0,
    courseMaterials: 0,
    questions: 0,
    courses: 0,
  })
})
