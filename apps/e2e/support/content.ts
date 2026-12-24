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

// Valid minimal 2-page PDF for testing PDF navigation controls and keyboard turns.
export const SAMPLE_TWO_PAGE_PDF_BUFFER = Buffer.from(
  `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj
4 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj
xref
0 5
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000121 00000 n 
0000000190 00000 n 
trailer << /Size 5 /Root 1 0 R >>
startxref
259
%%EOF
`,
  "utf8"
)

// Minimal ZIP header accepted by magic-byte validation for .pptx / .docx.
export const SAMPLE_ZIP_HEADER_BUFFER = Buffer.from([
  0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00,
])

export async function selectSeededCourse(
  page: Page,
  universityName: string = SEEDED_UNIVERSITY_NAME,
  courseOption: string = SEEDED_COURSE_OPTION
): Promise<void> {
  await page.getByTestId("university-combobox-trigger").click()
  await page.getByRole("option", { name: universityName }).click()

  await page.getByTestId("course-combobox-trigger").click()
  await page.getByRole("option", { name: courseOption }).click()
}
