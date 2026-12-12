import { expect, onTestFinished, test, vi } from "vitest"
import { client } from "../../../../packages/api-client/src/index.js"
import {
  formatActivityCounter,
  getOverviewEmptyState,
  getRecentCourseMaterialsEmptyState,
  getRecentQuestionsEmptyState,
  DEFAULT_PLATFORM_OVERVIEW,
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

test("overview falls back safely on network failure without throwing", async () => {
  vi.spyOn(globalThis, "fetch").mockRejectedValue(
    new Error("connect ECONNREFUSED")
  )
  onTestFinished(() => {
    vi.restoreAllMocks()
  })

  const res = await client.api.overview.$get().catch(() => null)
  const fallback = res && res.ok ? await res.json() : DEFAULT_PLATFORM_OVERVIEW
  expect(fallback.stats).toEqual({
    totalCourseMaterials: 0,
    totalQuestions: 0,
    activeCourses: 0,
  })
  expect(fallback.recentCourseMaterials).toEqual([])
  expect(fallback.recentQuestions).toEqual([])
})

test("overview returns parsed JSON payload when response is ok", async () => {
  const mockPayload = {
    stats: {
      totalCourseMaterials: 34,
      totalQuestions: 18,
      activeCourses: 7,
    },
    recentCourseMaterials: [
      {
        id: "cm-1",
        title: "Calculus Exam Solutions",
        courseMaterialType: "exam" as const,
        academicPeriod: "2024/2025 semester 1",
        createdAt: "2026-11-13T08:00:00.000Z",
        courseId: "c-1",
        courseCode: "MATH101",
        courseName: "Calculus I",
      },
    ],
    recentQuestions: [
      {
        id: "q-1",
        title: "Integration by parts formula",
        body: "What is the best way to choose u and dv?",
        createdAt: "2026-11-13T09:00:00.000Z",
        courseId: "c-1",
        courseCode: "MATH101",
        courseName: "Calculus I",
        studentId: "s-1",
        studentName: "Ada Lovelace",
        voteScore: 4,
        answerCount: 2,
      },
    ],
  }

  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify(mockPayload), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })
  )
  onTestFinished(() => {
    vi.restoreAllMocks()
  })

  const res = await client.api.overview.$get()
  expect(res.ok).toBe(true)
  const result = await res.json()
  if (!("stats" in result)) {
    throw new Error("Expected overview payload with stats")
  }
  expect(result.stats).toEqual(mockPayload.stats)
  expect(result.recentCourseMaterials).toHaveLength(1)
  expect(result.recentCourseMaterials[0]?.title).toBe("Calculus Exam Solutions")
  expect(result.recentQuestions).toHaveLength(1)
  expect(result.recentQuestions[0]?.studentName).toBe("Ada Lovelace")
})
