import { describe, expect, test } from "vitest"
import {
  buildDashboardUrl,
  defaultDashboardFilters,
  formatEditedLabel,
  formatMatchingCount,
  hasActiveDashboardFilters,
  parseDashboardAnswersParams,
  parseDashboardMaterialsParams,
  parseDashboardQuestionsParams,
  parseDashboardTab,
} from "../../app/dashboard/presentation.js"

describe("dashboard presentation helpers", () => {
  test("parseDashboardTab defaults unknown values to materials", () => {
    expect(parseDashboardTab(undefined)).toBe("materials")
    expect(parseDashboardTab("invalid")).toBe("materials")
    expect(parseDashboardTab("questions")).toBe("questions")
    expect(parseDashboardTab(["answers"])).toBe("answers")
  })

  test("parses query params safely for each dashboard view", () => {
    expect(
      parseDashboardMaterialsParams({
        q: "  midterm ",
        course: "course_1",
        type: "exam",
        sort: "title-asc",
        page: "3",
      })
    ).toEqual({
      q: "midterm",
      course: "course_1",
      type: "exam",
      sort: "title-asc",
      page: 3,
    })

    expect(
      parseDashboardMaterialsParams({
        course: "all",
        type: "invalid",
        sort: "invalid",
        page: "0",
      })
    ).toEqual(defaultDashboardFilters("materials"))

    expect(
      parseDashboardQuestionsParams({
        status: "unanswered",
        sort: "most-answers",
        page: "2",
      })
    ).toEqual({
      q: "",
      course: "",
      status: "unanswered",
      sort: "most-answers",
      page: 2,
    })

    expect(
      parseDashboardAnswersParams({
        status: "accepted",
        sort: "accepted-first",
      })
    ).toEqual({
      q: "",
      course: "",
      status: "accepted",
      sort: "accepted-first",
      page: 1,
    })
  })

  test("buildDashboardUrl omits default params cleanly", () => {
    expect(
      buildDashboardUrl("materials", defaultDashboardFilters("materials"))
    ).toBe("/dashboard")
    expect(
      buildDashboardUrl("questions", {
        q: "graph",
        course: "course_cs201",
        status: "open",
        sort: "most-answers",
        page: 2,
      })
    ).toBe(
      "/dashboard?tab=questions&q=graph&course=course_cs201&status=open&sort=most-answers&page=2"
    )
    expect(
      buildDashboardUrl("answers", defaultDashboardFilters("answers"))
    ).toBe("/dashboard?tab=answers")
  })

  test("hasActiveDashboardFilters detects search, filters, and non-default sort", () => {
    expect(
      hasActiveDashboardFilters(
        "materials",
        defaultDashboardFilters("materials")
      )
    ).toBe(false)
    expect(
      hasActiveDashboardFilters("materials", {
        ...defaultDashboardFilters("materials"),
        sort: "title-asc",
      })
    ).toBe(true)
    expect(
      hasActiveDashboardFilters("questions", {
        ...defaultDashboardFilters("questions"),
        status: "accepted",
      })
    ).toBe(true)
    expect(
      hasActiveDashboardFilters("answers", {
        ...defaultDashboardFilters("answers"),
        q: "proof",
      })
    ).toBe(true)
  })

  test("formats edited date label and matching item counts", () => {
    expect(formatEditedLabel(null)).toBeNull()
    expect(formatEditedLabel("2026-05-12T10:00:00Z")).toMatch(/^Edited /)
    expect(formatMatchingCount(1, 1, "Question", "Questions")).toBe(
      "Showing 1 of 1 Question"
    )
    expect(
      formatMatchingCount(5, 12, "Course Material", "Course Materials")
    ).toBe("Showing 5 of 12 Course Materials")
  })
})
