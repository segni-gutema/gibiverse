import type { Page } from "@playwright/test"

export const SEEDED_UNIVERSITY_NAME = "Gibiverse University"
export const SEEDED_COURSE_OPTION = "CS201 — Data Structures"

// Valid minimal 1-page PDF for deterministic upload/preview/download checks.
export const SAMPLE_PDF_BUFFER = Buffer.from(
  `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj
xref
0 4
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
trailer << /Size 4 /Root 1 0 R >>
startxref
190
%%EOF
`,
  "utf8"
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
