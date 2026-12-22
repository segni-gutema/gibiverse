import { expect, test } from "vitest"
import {
  buildQuestionsQuery,
  hasActiveQuestionFilters,
  parseQuestionSearchParams,
  questionCatalogEmptyState,
} from "../../app/questions/presentation.js"
import { ACTIVE_TOGGLE_CLASSES } from "../../lib/toggle-styles.js"

test("ACTIVE_TOGGLE_CLASSES provides emerald styling for active toggles", () => {
  expect(ACTIVE_TOGGLE_CLASSES).toContain("text-emerald-700")
  expect(ACTIVE_TOGGLE_CLASSES).toContain("bg-emerald-50")
  expect(ACTIVE_TOGGLE_CLASSES).toContain("border-emerald-600/30")
})

test("buildQuestionsQuery includes course, unanswered flag, and non-default sort", () => {
  expect(
    buildQuestionsQuery({
      courseId: null,
      universityId: null,
      sort: "newest",
      unanswered: false,
    })
  ).toBe("/api/questions")
  expect(
    buildQuestionsQuery({
      courseId: "course_1",
      universityId: "uni_1",
      sort: "oldest",
      unanswered: true,
    })
  ).toBe(
    "/api/questions?universityId=uni_1&courseId=course_1&unanswered=true&sort=oldest"
  )
})

test("parseQuestionSearchParams reads filters and ignores invalid sorts", () => {
  expect(
    parseQuestionSearchParams({
      universityId: "uni_1",
      courseId: "course_1",
      unanswered: "true",
      sort: "oldest",
    })
  ).toEqual({
    universityId: "uni_1",
    departmentId: null,
    courseId: "course_1",
    unanswered: true,
    sort: "oldest",
  })
  expect(
    parseQuestionSearchParams({
      sort: "unanswered",
    })
  ).toEqual({
    universityId: null,
    departmentId: null,
    courseId: null,
    unanswered: false,
    sort: "newest",
  })
})

test("questionCatalogEmptyState distinguishes filtered vs empty catalog", () => {
  expect(
    questionCatalogEmptyState({
      courseId: null,
      universityId: null,
      sort: "newest",
    })
  ).toEqual({
    title: "No questions yet",
    description: "Be the first to ask an academic question for your courses.",
  })
  expect(
    hasActiveQuestionFilters({
      courseId: "course_1",
      universityId: null,
      sort: "newest",
    })
  ).toBe(true)
  expect(
    hasActiveQuestionFilters({
      courseId: null,
      universityId: null,
      sort: "newest",
      unanswered: true,
    })
  ).toBe(true)
  expect(
    questionCatalogEmptyState({
      courseId: "course_1",
      universityId: null,
      sort: "newest",
    }).title
  ).toMatch(/match/i)
})
