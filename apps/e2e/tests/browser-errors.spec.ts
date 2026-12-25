import crypto from "node:crypto"
import { SAMPLE_PDF_BUFFER, selectSeededCourse } from "../support/content.js"
import { expect, test } from "../support/fixtures.js"
import { signInStudentViaUi } from "../support/student.js"

test.describe("Browser error and network failure journeys", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-chromium",
      "Browser error journeys run on desktop-chromium"
    )
  })

  test("Course Material upload shows error state on aborted network request and recovers on retry", async ({
    page,
    seedStudent,
  }) => {
    const uniqueId = crypto.randomUUID().slice(0, 8)
    const fileName = `retry-material-${uniqueId}.pdf`
    const materialTitle = `E2E Retry Material ${uniqueId}`

    const student = await seedStudent()
    await signInStudentViaUi(page, student)
    await page.goto("/course-materials/upload")

    const dialog = page.getByRole("dialog")
    await dialog.locator('input[type="file"]').setInputFiles({
      name: fileName,
      mimeType: "application/pdf",
      buffer: SAMPLE_PDF_BUFFER,
    })
    await dialog.getByRole("button", { name: "Continue" }).click()
    await dialog.getByLabel("Title").fill(materialTitle)
    await selectSeededCourse(page)

    const uploadRoute = "**/api/course-materials/upload-intent"
    await page.route(uploadRoute, async (route) => {
      if (route.request().method() === "POST") {
        await route.abort("failed")
        return
      }
      await route.continue()
    })

    await dialog.getByRole("button", { name: "Upload" }).click()

    await expect(dialog.getByText("Network error during upload")).toBeVisible()
    await expect(
      dialog.getByRole("button", { name: "Retry upload" })
    ).toBeVisible()
    await expect(
      dialog.getByRole("button", { name: "Edit details" })
    ).toBeVisible()

    // Remove network fault and retry without re-entering metadata
    await page.unroute(uploadRoute)
    await dialog.getByRole("button", { name: "Retry upload" }).click()

    await page.waitForURL(/\/course-materials\/[^/]+$/)
    await expect(
      page.getByRole("heading", { name: materialTitle })
    ).toBeVisible()
  })

  test("Dedicated Ask Question form displays server error alert and stays on page when API returns 500", async ({
    page,
    seedStudent,
  }) => {
    const uniqueId = crypto.randomUUID().slice(0, 8)
    const student = await seedStudent()
    await signInStudentViaUi(page, student)
    await page.goto("/questions/ask")

    const form = page.getByTestId("ask-question-form")
    await expect(form).toBeVisible()
    await selectSeededCourse(page)
    await form.getByLabel("Title").fill(`E2E Error Question ${uniqueId}`)
    await form
      .getByLabel("Question body")
      .fill("Should preserve the form on API failure.")

    await page.route("**/api/questions", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: "Database unavailable" }),
        })
        return
      }
      await route.continue()
    })

    await form.getByRole("button", { name: "Post Question" }).click()

    await expect(form.getByRole("alert")).toContainText("Database unavailable")
    await expect(form).toBeVisible()
    await expect(page).toHaveURL(/\/questions\/ask/)
  })

  test("Answer submission shows error alert when API fails", async ({
    page,
    seedStudent,
  }) => {
    const uniqueId = crypto.randomUUID().slice(0, 8)
    const questionTitle = `E2E Failure Target ${uniqueId}`
    const draftAnswer = `Draft answer preserved on failure ${uniqueId}`

    const student = await seedStudent()
    await signInStudentViaUi(page, student)

    // Create a real Question to test Answer failure handling on its detail page
    const createRes = await page.request.post("/api/questions", {
      data: {
        courseId: "course_cs201",
        title: questionTitle,
        body: "Testing selective API failures on Question detail page.",
      },
    })
    expect(createRes.ok()).toBe(true)
    const createdQuestion = (await createRes.json()) as { id: string }

    await page.goto(`/questions/${createdQuestion.id}`)
    await expect(
      page.getByRole("heading", { name: questionTitle })
    ).toBeVisible()

    // Fail Answer submission with 500 -> shows role="alert" and keeps draft text
    await page.route("**/api/questions/*/answers", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: "Answer service down" }),
        })
        return
      }
      await route.continue()
    })

    const answerInput = page.getByTestId("answer-body-input")
    await answerInput.fill(draftAnswer)
    await page.getByTestId("submit-answer-button").click()

    await expect(
      page.getByTestId("answer-composer-form").getByRole("alert")
    ).toContainText("Answer service down")
    await expect(answerInput).toHaveValue(draftAnswer)
  })
})
