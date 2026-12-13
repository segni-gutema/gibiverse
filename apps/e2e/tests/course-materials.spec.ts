import crypto from "node:crypto"
import fs from "node:fs/promises"
import {
  SAMPLE_PNG_BUFFER,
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

  test("Student can upload an allowlisted Course Material, preview it inline, and download the attachment", async ({
    page,
    seedStudent,
  }) => {
    const uniqueId = crypto.randomUUID().slice(0, 8)
    const fileName = `cs201-notes-${uniqueId}.png`
    const materialTitle = `E2E Course Material ${uniqueId}`

    const student = await seedStudent()
    await signInStudentViaUi(page, student)

    await page.goto("/course-materials/upload")

    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()

    // Step 1: attach an allowlisted PNG Course Material
    await dialog.locator('input[type="file"]').setInputFiles({
      name: fileName,
      mimeType: "image/png",
      buffer: SAMPLE_PNG_BUFFER,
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

    // Inline image preview loads cleanly
    const previewContainer = page.getByTestId("preview-image")
    await expect(previewContainer).toBeVisible()
    const previewImage = previewContainer.locator("img")
    await expect(previewImage).toBeVisible()
    await expect
      .poll(() =>
        previewImage.evaluate((img) => {
          return img instanceof HTMLImageElement && img.complete
            ? img.naturalWidth
            : 0
        })
      )
      .toBeGreaterThan(0)

    // Download attachment matches uploaded file
    const downloadPromise = page.waitForEvent("download")
    await page.getByTestId("download-button").click()
    const download = await downloadPromise

    expect(download.suggestedFilename()).toBe(fileName)
    const downloadPath = await download.path()
    expect(downloadPath).toBeTruthy()
    if (downloadPath) {
      const downloadedBytes = await fs.readFile(downloadPath)
      expect(downloadedBytes.equals(SAMPLE_PNG_BUFFER)).toBe(true)
    }

    // Course Material is also discoverable from the catalog
    await page.goto("/course-materials")
    await expect(page.getByText(materialTitle)).toBeVisible()
  })
})
