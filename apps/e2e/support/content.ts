import type { Page } from "@playwright/test"

export const SEEDED_UNIVERSITY_NAME = "Gibiverse University"
export const SEEDED_COURSE_OPTION = "CS201 — Data Structures"

// Valid 1x1 transparent PNG image for deterministic upload/preview/download checks.
export const SAMPLE_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
)

export async function selectSeededCourse(
  page: Page,
  universityName: string = SEEDED_UNIVERSITY_NAME,
  courseOption: string = SEEDED_COURSE_OPTION
): Promise<void> {
  await page.getByTestId("university-picker-trigger").click()
  await page.getByRole("option", { name: universityName }).click()

  await page.getByTestId("course-picker-trigger").click()
  await page.getByRole("option", { name: courseOption }).click()
}
