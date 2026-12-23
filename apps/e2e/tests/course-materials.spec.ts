import crypto from "node:crypto"
import fs from "node:fs/promises"
import {
  SAMPLE_PDF_BUFFER,
  SAMPLE_TWO_PAGE_PDF_BUFFER,
  SAMPLE_ZIP_HEADER_BUFFER,
  SEEDED_UNIVERSITY_NAME,
  selectSeededCourse,
} from "../support/content.js"
import { expect, test } from "../support/fixtures.js"
import { signInStudentViaUi } from "../support/student.js"

test.describe("Course Material upload, preview, and download journey", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-chromium",
      "Course Material write journey runs on desktop-chromium"
    )
  })

  test("Student can upload a PDF Course Material via presigned flow, preview it, and download via 302 redirect", async ({
    page,
    seedStudent,
  }) => {
    const uniqueId = crypto.randomUUID().slice(0, 8)
    const fileName = `cs201-notes-${uniqueId}.pdf`
    const materialTitle = `E2E Course Material ${uniqueId}`

    const student = await seedStudent()
    await signInStudentViaUi(page, student)

    await page.goto("/course-materials/upload")

    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()

    // Step 1: attach an allowlisted PDF Course Material
    await dialog.locator('input[type="file"]').setInputFiles({
      name: fileName,
      mimeType: "application/pdf",
      buffer: SAMPLE_PDF_BUFFER,
    })

    await expect(dialog.getByText(fileName)).toBeVisible()
    await dialog.getByRole("button", { name: "Continue" }).click()

    // Step 2: fill metadata (Title, University, Course)
    await dialog.getByLabel("Title").fill(materialTitle)
    await selectSeededCourse(page)

    await dialog.getByRole("button", { name: "Upload" }).click()

    // Redirects to the Course Material detail page
    await page.waitForURL(/\/course-materials\/[^/]+$/)
    await expect(page).not.toHaveURL(/\/course-materials\/upload$/)

    await expect(
      page.getByRole("heading", { name: materialTitle })
    ).toBeVisible()
    await expect(page.getByText(SEEDED_UNIVERSITY_NAME)).toBeVisible()
    await expect(page.getByText(/CS201/)).toBeVisible()
    await expect(page.getByText(`Uploaded by ${student.name}`)).toBeVisible()

    // Inline PDF preview loads cleanly via preview-url
    const previewContainer = page.getByTestId("preview-pdf")
    await expect(previewContainer).toBeVisible()
    await expect(previewContainer.getByText(/Page 1 of 1/)).toBeVisible()

    // Download attachment matches uploaded PDF via 302 redirect
    const downloadPromise = page.waitForEvent("download")
    await page.getByTestId("download-button").click()
    const download = await downloadPromise

    expect(download.suggestedFilename()).toBe(fileName)
    const downloadPath = await download.path()
    expect(downloadPath).toBeTruthy()
    if (downloadPath) {
      const downloadedBytes = await fs.readFile(downloadPath)
      expect(downloadedBytes.equals(SAMPLE_PDF_BUFFER)).toBe(true)
    }

    // Course Material is also discoverable from the catalog
    await page.goto("/course-materials")
    await expect(page.getByText(materialTitle)).toBeVisible()
  })

  test("PDF preview supports zoom, fit width, page jump, arrow keys, and 1x expired preview-url refresh", async ({
    page,
    seedStudent,
  }) => {
    const uniqueId = crypto.randomUUID().slice(0, 8)
    const fileName = `cs201-multipage-${uniqueId}.pdf`
    const materialTitle = `E2E Multi-Page PDF ${uniqueId}`

    const student = await seedStudent()
    await signInStudentViaUi(page, student)

    await page.goto("/course-materials/upload")
    const dialog = page.getByRole("dialog")
    await dialog.locator('input[type="file"]').setInputFiles({
      name: fileName,
      mimeType: "application/pdf",
      buffer: SAMPLE_TWO_PAGE_PDF_BUFFER,
    })
    await dialog.getByRole("button", { name: "Continue" }).click()
    await dialog.getByLabel("Title").fill(materialTitle)
    await selectSeededCourse(page)
    await dialog.getByRole("button", { name: "Upload" }).click()

    await page.waitForURL(/\/course-materials\/[^/]+$/)
    await expect(page).not.toHaveURL(/\/course-materials\/upload$/)
    const detailUrl = page.url()

    const preview = page.getByTestId("preview-pdf")
    await expect(preview.getByText(/Page 1 of 2/)).toBeVisible()

    // Zoom controls
    const zoomLevel = preview.getByTestId("pdf-zoom-level")
    await expect(zoomLevel).toHaveText("100%")
    await preview.getByRole("button", { name: "Zoom in" }).click()
    await expect(zoomLevel).toHaveText("125%")
    await preview.getByRole("button", { name: "Fit width" }).click()
    await expect(zoomLevel).toHaveText("100%")

    // Keyboard navigation and editable page jump
    await page.keyboard.press("ArrowRight")
    await expect(preview.getByText(/Page 2 of 2/)).toBeVisible()
    await page.keyboard.press("ArrowLeft")
    await expect(preview.getByText(/Page 1 of 2/)).toBeVisible()

    const pageInput = preview.getByLabel("Page number")
    await pageInput.fill("2")
    await pageInput.press("Enter")
    await expect(preview.getByText(/Page 2 of 2/)).toBeVisible()

    // Simulate expired first preview-url and verify 1x automatic refresh succeeds
    let previewUrlCalls = 0
    await page.route("**/api/course-materials/*/preview-url", async (route) => {
      previewUrlCalls += 1
      const response = await route.fetch()
      const data = (await response.json()) as {
        url: string
        expiresAt: string
      }
      if (previewUrlCalls === 1) {
        await route.fulfill({
          response,
          json: {
            url: "/api/files/expired-e2e-preview.pdf",
            expiresAt: data.expiresAt,
          },
        })
        return
      }
      await route.fulfill({ response, json: data })
    })
    await page.route("**/api/files/expired-e2e-preview.pdf", (route) =>
      route.fulfill({ status: 403, body: "Signature expired" })
    )

    await page.goto(detailUrl)
    await expect(
      page.getByTestId("preview-pdf").getByText(/Page 1 of 2/)
    ).toBeVisible()
    expect(previewUrlCalls).toBe(2)
  })

  test("PPTX Course Material shows download-only panel with PDF export tip", async ({
    page,
    seedStudent,
  }) => {
    const uniqueId = crypto.randomUUID().slice(0, 8)
    const fileName = `cs201-slides-${uniqueId}.pptx`
    const materialTitle = `E2E Slides ${uniqueId}`

    const student = await seedStudent()
    await signInStudentViaUi(page, student)

    await page.goto("/course-materials/upload")
    const dialog = page.getByRole("dialog")
    await dialog.locator('input[type="file"]').setInputFiles({
      name: fileName,
      mimeType:
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      buffer: SAMPLE_ZIP_HEADER_BUFFER,
    })
    await dialog.getByRole("button", { name: "Continue" }).click()
    await dialog.getByLabel("Title").fill(materialTitle)
    await selectSeededCourse(page)
    await dialog.getByRole("button", { name: "Upload" }).click()

    await page.waitForURL(/\/course-materials\/[^/]+$/)
    const fallback = page.getByTestId("preview-fallback")
    await expect(fallback).toBeVisible()
    await expect(
      fallback.getByText(/export slides as PDF for instant inline preview/i)
    ).toBeVisible()
    await expect(
      fallback.getByRole("button", { name: "Download" })
    ).toBeVisible()
  })
})
