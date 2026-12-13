import { expect, it } from "vitest"
import { formatAcademicPeriod } from "@gibiverse/shared/utils"
import {
  academicPeriodSchema,
  searchTypeSchema,
} from "@gibiverse/shared/validation"
import type { AcademicPeriod, SearchType } from "@gibiverse/shared/types"

it("apps/api can import and use @gibiverse/shared subpaths", () => {
  const period: AcademicPeriod = "2026/2027 semester 1"
  const parsed = academicPeriodSchema.parse(period)
  expect(parsed).toBe("2026/2027 semester 1")
  expect(formatAcademicPeriod(parsed)).toBe("2026/2027 Semester 1")

  const searchType: SearchType = "questions"
  const parsedSearchType = searchTypeSchema.parse(searchType)
  expect(parsedSearchType).toBe("questions")
})
