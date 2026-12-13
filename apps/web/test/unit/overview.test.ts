import { expect, test } from "vitest"
import {
  formatActivityCounter,
  getOverviewEmptyState,
  getRecentCourseMaterialsEmptyState,
  getRecentQuestionsEmptyState,
} from "../../app/home-presentation.js"

test("formatActivityCounter formats numbers with localized grouping", () => {
  expect(formatActivityCounter(0)).toBe("0")
  expect(formatActivityCounter(42)).toBe("42")
  expect(formatActivityCounter(1250)).toBe("1,250")
  expect(formatActivityCounter(1000000)).toBe("1,000,000")
})

test("getOverviewEmptyState distinguishes empty platforms from active ones", () => {
  const emptyState = getOverviewEmptyState({
    totalCourseMaterials: 0,
    totalQuestions: 0,
    activeCourses: 0,
  })
  expect(emptyState.hasActivity).toBe(false)
  expect(emptyState.title).toMatch(/welcome/i)
  expect(emptyState.description).toMatch(/first to share|community/i)
  const activeState = getOverviewEmptyState({
    totalCourseMaterials: 12,
    totalQuestions: 5,
    activeCourses: 3,
  })
  expect(activeState.hasActivity).toBe(true)
})

test("getRecentCourseMaterialsEmptyState and getRecentQuestionsEmptyState guide students", () => {
  const resEmpty = getRecentCourseMaterialsEmptyState()
  expect(resEmpty.title).toMatch(/no course materials/i)
  expect(resEmpty.description).toMatch(/share|upload/i)

  const qEmpty = getRecentQuestionsEmptyState()
  expect(qEmpty.title).toMatch(/no questions/i)
  expect(qEmpty.description).toMatch(/first.*question|discussion/i)
})
