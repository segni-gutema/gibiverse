import { expect, test } from "vitest"
import { formatAcademicPeriod } from "@gibiverse/shared/utils"
import {
  academicPeriodSchema,
  searchTypeSchema,
} from "@gibiverse/shared/validation"
import type { AcademicPeriod, SearchType } from "@gibiverse/shared/types"

test("apps/web can import and use @gibiverse/shared subpaths", () => {
  const period: AcademicPeriod = "2026/2027 semester 2"
  const parsed = academicPeriodSchema.parse(period)
  expect(parsed).toBe("2026/2027 semester 2")
  expect(formatAcademicPeriod(parsed)).toBe("2026/2027 Semester 2")

  const searchType: SearchType = "course-materials"
  const parsedSearchType = searchTypeSchema.parse(searchType)
  expect(parsedSearchType).toBe("course-materials")
})
