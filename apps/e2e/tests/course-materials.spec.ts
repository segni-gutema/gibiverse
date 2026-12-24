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

  test("Author can edit Course Material metadata without replacing the file and permanently delete it", async ({
    page,
    seedStudent,
  }) => {
    const uniqueId = crypto.randomUUID().slice(0, 8)
    const fileName = `cs201-editable-${uniqueId}.pdf`
    const materialTitle = `E2E Editable Material ${uniqueId}`
    const updatedTitle = `E2E Edited Material ${uniqueId}`
    const year = new Date().getFullYear()
    const nextPeriodLabel = `${year}/${year + 1} Semester 2`

    const student = await seedStudent()
    await signInStudentViaUi(page, student)

    await page.goto("/course-materials/upload")
    const uploadDialog = page.getByRole("dialog")
    await uploadDialog.locator('input[type="file"]').setInputFiles({
      name: fileName,
      mimeType: "application/pdf",
      buffer: SAMPLE_PDF_BUFFER,
    })
    await uploadDialog.getByRole("button", { name: "Continue" }).click()
    await uploadDialog.getByLabel("Title").fill(materialTitle)
    await selectSeededCourse(page)
    await uploadDialog.getByRole("button", { name: "Upload" }).click()

    await page.waitForURL(/\/course-materials\/[^/]+$/)
    await expect(page).not.toHaveURL(/\/course-materials\/upload$/)
    const detailPath = new URL(page.url()).pathname
    await expect(
      page.getByRole("heading", { name: materialTitle })
    ).toBeVisible()
    await expect(page.getByTestId("edited-indicator")).toHaveCount(0)
    await expect(page.getByTestId("edit-course-material-button")).toBeVisible()
    await expect(
      page.getByTestId("delete-course-material-button")
    ).toBeVisible()

    // Edit metadata through the Dialog
    await page.getByTestId("edit-course-material-button").click()
    const editDialog = page.getByRole("dialog")
    await expect(editDialog).toBeVisible()
    await expect(
      editDialog.getByRole("heading", { name: "Edit Course Material" })
    ).toBeVisible()
    await expect(editDialog).toContainText(/uploaded file cannot be replaced/i)
    await expect(editDialog).toContainText(fileName)
    await expect(editDialog).toContainText(/cannot be replaced/i)

    await expect(
      editDialog.getByTestId("university-combobox-trigger")
    ).toBeEnabled()
    await editDialog.getByLabel("Title").fill(updatedTitle)
    await editDialog.getByTestId("edit-course-material-type-trigger").click()
    await page.getByRole("option", { name: "Lecture Notes" }).click()
    await editDialog.getByTestId("edit-academic-period-trigger").click()
    await page.getByRole("option", { name: nextPeriodLabel }).click()
    await editDialog.getByTestId("course-combobox-trigger").click()
    await page.getByRole("option", { name: "MA101 — Calculus I" }).click()

    await editDialog.getByRole("button", { name: "Save Changes" }).click()
    await expect(editDialog).not.toBeVisible()
    await expect(
      page.getByRole("heading", { name: updatedTitle })
    ).toBeVisible()
    await expect(page.getByText(/MA101/)).toBeVisible()
    await expect(page.getByText(nextPeriodLabel)).toBeVisible()
    await expect(page.getByTestId("edited-indicator")).toHaveText(/^Edited /)

    const apiDetailPath = detailPath.replace(
      /^\/course-materials\//,
      "/api/course-materials/"
    )
    const editedRes = await page.request.get(apiDetailPath)
    expect(editedRes.status()).toBe(200)
    const editedBody = (await editedRes.json()) as {
      title: string
      courseMaterialType: string
      academicPeriod: string
      courseId: string
      fileName: string
      mimeType: string
      fileSize: number
      editedAt: string | null
    }
    expect(editedBody).toMatchObject({
      title: updatedTitle,
      courseMaterialType: "notes",
      academicPeriod: `${year}/${year + 1} semester 2`,
      courseId: "course_ma101",
      fileName,
      mimeType: "application/pdf",
      fileSize: SAMPLE_PDF_BUFFER.byteLength,
    })
    expect(editedBody.editedAt).toBeTruthy()

    // Delete via destructive confirmation Dialog and redirect to catalog
    await page.getByTestId("delete-course-material-button").click()
    const deleteDialog = page.getByRole("dialog")
    await expect(deleteDialog).toBeVisible()
    await expect(
      deleteDialog.getByRole("heading", { name: "Delete Course Material" })
    ).toBeVisible()
    await expect(deleteDialog).toContainText(updatedTitle)
    await expect(deleteDialog).toContainText(/cannot be undone/i)

    await deleteDialog
      .getByRole("button", { name: "Delete Permanently" })
      .click()
    await page.waitForURL(/\/course-materials$/)
    await expect(
      page.getByRole("heading", { name: "Course Materials", exact: true })
    ).toBeVisible()
    await expect(page.getByText(updatedTitle)).toHaveCount(0)

    const deletedRes = await page.request.get(apiDetailPath)
    expect(deletedRes.status()).toBe(404)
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
