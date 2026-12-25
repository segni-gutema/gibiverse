import { http, HttpResponse } from "msw"
import { expect, test } from "vitest"
import { client } from "@gibiverse/api-client"
import { DEFAULT_PLATFORM_OVERVIEW } from "../../app/home-presentation.js"
import { setupMswServer } from "./msw-server.js"

const server = setupMswServer()

test("overview falls back safely on network failure without throwing", async () => {
  server.use(http.get("*/api/overview", () => HttpResponse.error()))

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
        answerCount: 2,
        attachmentCount: 0,
      },
    ],
  }

  server.use(http.get("*/api/overview", () => HttpResponse.json(mockPayload)))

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
