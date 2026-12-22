import { expect, test } from "vitest"
import {
  buildQuestionsQuery,
  hasActiveQuestionFilters,
  questionCatalogEmptyState,
} from "../../app/questions/presentation.js"
import { ACTIVE_TOGGLE_CLASSES } from "../../lib/toggle-styles.js"

test("ACTIVE_TOGGLE_CLASSES provides emerald styling for active toggles", () => {
  expect(ACTIVE_TOGGLE_CLASSES).toContain("text-emerald-700")
  expect(ACTIVE_TOGGLE_CLASSES).toContain("bg-emerald-50")
  expect(ACTIVE_TOGGLE_CLASSES).toContain("border-emerald-600/30")
})

test("buildQuestionsQuery includes course and non-default sort", () => {
  expect(
    buildQuestionsQuery({
      courseId: null,
      universityId: null,
      sort: "newest",
    })
  ).toBe("/api/questions")
  expect(
    buildQuestionsQuery({
      courseId: "course_1",
      universityId: "uni_1",
      sort: "unanswered",
    })
  ).toBe("/api/questions?courseId=course_1&universityId=uni_1&sort=unanswered")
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
    questionCatalogEmptyState({
      courseId: "course_1",
      universityId: null,
      sort: "newest",
    }).title
  ).toMatch(/match/i)
})
