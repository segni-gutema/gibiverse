import { getDbPool } from "../support/db.js"
import { expect, test } from "../support/fixtures.js"
import { signInStudentViaUi } from "../support/student.js"

test.describe("Personal contributions Dashboard (desktop)", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-chromium",
      "Desktop dashboard tests run on desktop-chromium"
    )
  })

  test("User browses, filters, edits, and deletes personal Course Materials, Questions, and Answers with live rail counts", async ({
    page,
    seedStudent,
  }) => {
    const author = await seedStudent({ name: "Dashboard Owner" })
    const peer = await seedStudent({ name: "Dashboard Peer" })

    const stamp = Date.now()
    const createdQuestionIds: string[] = []
    const createdAnswerIds: string[] = []
    let createdMaterialId: string | null = null

    try {
      // Seed content as author
      await signInStudentViaUi(page, author)

      // Upload a Course Material via presigned flow
      const pdfBytes = Buffer.from("%PDF-1.4\n%dashboard test pdf\n")
      const intentRes = await page.request.post(
        "/api/course-materials/upload-intent",
        {
          data: {
            title: `Dash Material ${stamp}`,
            courseId: "course_cs201",
            courseMaterialType: "notes",
            academicPeriod: "2026/2027 semester 1",
            fileName: "dash-notes.pdf",
            mimeType: "application/pdf",
            fileSize: pdfBytes.byteLength,
          },
        }
      )
      expect(intentRes.ok()).toBe(true)
      const intent = (await intentRes.json()) as {
        uploadUrl: string
        uploadToken: string
      }

      const uploadPutRes = await page.request.put(intent.uploadUrl, {
        headers: {
          "content-type": "application/pdf",
          "content-length": String(pdfBytes.byteLength),
        },
        data: pdfBytes,
      })
      expect(uploadPutRes.ok()).toBe(true)

      const confirmRes = await page.request.post("/api/course-materials", {
        data: {
          uploadToken: intent.uploadToken,
          title: `Dash Material ${stamp}`,
          courseId: "course_cs201",
          courseMaterialType: "notes",
          academicPeriod: "2026/2027 semester 1",
        },
      })
      expect(confirmRes.ok()).toBe(true)
      const createdMaterial = (await confirmRes.json()) as { id: string }
      createdMaterialId = createdMaterial.id

      // Create an unanswered Question (deletable)
      const qEmptyRes = await page.request.post("/api/questions", {
        data: {
          title: `Dash Empty Q ${stamp}`,
          body: "No answers yet.",
          courseId: "course_cs201",
        },
      })
      expect(qEmptyRes.ok()).toBe(true)
      const qEmpty = (await qEmptyRes.json()) as { id: string }
      createdQuestionIds.push(qEmpty.id)

      // Create a Question that will receive a peer answer (delete disabled)
      const qAnsweredRes = await page.request.post("/api/questions", {
        data: {
          title: `Dash Answered Q ${stamp}`,
          body: "Has an answer.",
          courseId: "course_cs201",
        },
      })
      expect(qAnsweredRes.ok()).toBe(true)
      const qAnswered = (await qAnsweredRes.json()) as { id: string }
      createdQuestionIds.push(qAnswered.id)

      // Sign in as peer in isolated context to answer qAnswered and create a peer question
      await signInStudentViaUi(page, peer)
      const peerAnswerRes = await page.request.post(
        `/api/questions/${qAnswered.id}/answers`,
        { data: { body: "Peer reply preventing deletion." } }
      )
      expect(peerAnswerRes.ok()).toBe(true)
      const peerAns = (await peerAnswerRes.json()) as { id: string }
      createdAnswerIds.push(peerAns.id)

      const peerQuestionRes = await page.request.post("/api/questions", {
        data: {
          title: `Peer Question ${stamp}`,
          body: "Author will answer this.",
          courseId: "course_cs201",
        },
      })
      expect(peerQuestionRes.ok()).toBe(true)
      const peerQuestion = (await peerQuestionRes.json()) as { id: string }
      createdQuestionIds.push(peerQuestion.id)

      // Switch back to author and post an Answer to peerQuestion
      await signInStudentViaUi(page, author)
      const authorAnswerRes = await page.request.post(
        `/api/questions/${peerQuestion.id}/answers`,
        { data: { body: `Author Answer ${stamp}` } }
      )
      expect(authorAnswerRes.ok()).toBe(true)
      const authorAns = (await authorAnswerRes.json()) as { id: string }
      createdAnswerIds.push(authorAns.id)

      // Peer accepts author's answer
      await signInStudentViaUi(page, peer)
      const acceptRes = await page.request.post(
        `/api/questions/${peerQuestion.id}/accept`,
        { data: { answerId: authorAns.id } }
      )
      expect(acceptRes.ok()).toBe(true)

      // Author opens /dashboard
      await signInStudentViaUi(page, author)
      await page.goto("/dashboard")

      // Verify live rail counts: 1 material, 2 questions, 1 answer
      await expect(
        page.getByTestId("dashboard-rail-count-materials")
      ).toHaveText("1")
      await expect(
        page.getByTestId("dashboard-rail-count-questions")
      ).toHaveText("2")
      await expect(page.getByTestId("dashboard-rail-count-answers")).toHaveText(
        "1"
      )

      // Personal Course Material row visible and editable in place
      await expect(
        page.getByTestId(`dashboard-material-row-${createdMaterialId}`)
      ).toContainText(`Dash Material ${stamp}`)

      await page
        .getByTestId(`dashboard-material-edit-${createdMaterialId}`)
        .click()
      await page
        .locator("#edit-course-material-title")
        .fill(`Dash Material Edited ${stamp}`)
      await page.getByRole("button", { name: "Save Changes" }).click()
      await expect(
        page.getByTestId(`dashboard-material-row-${createdMaterialId}`)
      ).toContainText(`Dash Material Edited ${stamp}`)

      // Search syncs URL and filters out unrelated items
      await page.getByTestId("dashboard-search-input").fill("nomatchxyz")
      await expect(page).toHaveURL(/q=nomatchxyz/)
      await expect(page.getByTestId("dashboard-empty-state")).toBeVisible()
      await page.getByTestId("dashboard-reset-filters").click()
      await expect(page).toHaveURL(/\/dashboard$/)

      // Delete Course Material in place updates rail count
      await page
        .getByTestId(`dashboard-material-delete-${createdMaterialId}`)
        .click()
      await page.getByRole("button", { name: "Delete Permanently" }).click()
      await expect(
        page.getByTestId("dashboard-rail-count-materials")
      ).toHaveText("0")
      createdMaterialId = null

      // Questions view
      await page
        .getByTestId("dashboard-desktop-rail")
        .getByRole("link", { name: /Questions/ })
        .click()
      await expect(page).toHaveURL(/\/dashboard\?tab=questions/)

      // Peer question must not appear
      await expect(
        page.getByTestId(`dashboard-question-row-${peerQuestion.id}`)
      ).toHaveCount(0)

      // Answered question delete is disabled; unanswered question can be deleted
      await expect(
        page.getByTestId(`dashboard-question-delete-${qAnswered.id}`)
      ).toBeDisabled()
      await page.getByTestId(`dashboard-question-delete-${qEmpty.id}`).click()
      await page.getByTestId("question-delete-confirm").click()
      await expect(
        page.getByTestId("dashboard-rail-count-questions")
      ).toHaveText("1")

      // Answers view
      await page
        .getByTestId("dashboard-desktop-rail")
        .getByRole("link", { name: /Answers/ })
        .click()
      await expect(page).toHaveURL(/\/dashboard\?tab=answers/)

      await expect(
        page.getByTestId(`dashboard-answer-accepted-${authorAns.id}`)
      ).toBeVisible()

      // Edit Answer in modal Dialog
      await page.getByTestId(`dashboard-answer-edit-${authorAns.id}`).click()
      await expect(page.getByTestId("answer-edit-dialog")).toBeVisible()
      await page
        .getByTestId("answer-edit-body-input")
        .fill(`Author Answer Edited ${stamp}`)
      await page.getByTestId("answer-edit-submit").click()
      await expect(
        page.getByTestId(`dashboard-answer-row-${authorAns.id}`)
      ).toContainText(`Author Answer Edited ${stamp}`)

      // Delete Accepted Answer shows warning and clears rail count
      await page.getByTestId(`dashboard-answer-delete-${authorAns.id}`).click()
      await expect(
        page.getByTestId("accepted-answer-delete-warning")
      ).toBeVisible()
      await page.getByTestId("answer-delete-confirm").click()
      await expect(page.getByTestId("dashboard-rail-count-answers")).toHaveText(
        "0"
      )
    } finally {
      const pool = getDbPool()
      if (createdMaterialId) {
        await pool.query("DELETE FROM course_material WHERE id = $1", [
          createdMaterialId,
        ])
      }
      for (const id of createdAnswerIds) {
        await pool.query("DELETE FROM answer WHERE id = $1", [id])
      }
      for (const id of createdQuestionIds) {
        await pool.query("DELETE FROM question WHERE id = $1", [id])
      }
    }
  })
})
