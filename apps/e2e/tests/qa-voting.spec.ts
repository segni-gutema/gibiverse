import crypto from "node:crypto"
import { selectSeededCourse } from "../support/content.js"
import { expect, test } from "../support/fixtures.js"
import { signInStudentViaUi } from "../support/student.js"

test.describe("Q&A, Voting, and Accepted Answer journey", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-chromium",
      "Q&A and Voting journey runs on desktop-chromium"
    )
  })

  test("Student A asks a Question, Student B answers and votes without accept permission, and Student A marks an Accepted Answer that persists", async ({
    browser,
    page,
    seedStudent,
  }) => {
    const uniqueId = crypto.randomUUID().slice(0, 8)
    const questionTitle = `E2E Question ${uniqueId}: Binary tree traversal`
    const questionBody = `How do I compare in-order and pre-order traversal for ${uniqueId}?`
    const answerBody = `In-order visits left-root-right, while pre-order visits root-left-right (${uniqueId}).`

    const studentA = await seedStudent({ name: `Student A ${uniqueId}` })
    const studentB = await seedStudent({ name: `Student B ${uniqueId}` })

    // Student A asks a Question
    await signInStudentViaUi(page, studentA)
    await page.goto("/questions/ask")

    const askDialog = page.getByRole("dialog")
    await expect(askDialog).toBeVisible()
    await selectSeededCourse(page)
    await askDialog.getByLabel("Title").fill(questionTitle)
    await askDialog.getByLabel("Question").fill(questionBody)
    await askDialog.getByRole("button", { name: "Post Question" }).click()

    await page.waitForURL((url) => url.pathname === "/questions")
    const questionLink = page.getByRole("link", { name: questionTitle })
    await expect(questionLink).toBeVisible()
    await questionLink.click()

    await page.waitForURL(/\/questions\/[^/]+$/)
    const questionUrl = page.url()
    const questionId = questionUrl.split("/").pop() ?? ""
    expect(questionId.length).toBeGreaterThan(0)

    await expect(
      page.getByRole("heading", { name: questionTitle })
    ).toBeVisible()
    await expect(page.getByTestId("question-body")).toContainText(questionBody)

    // Student B opens the same Question in an isolated browser context
    const studentBContext = await browser.newContext()
    let answerId: string | undefined
    try {
      const studentBPage = await studentBContext.newPage()
      await signInStudentViaUi(studentBPage, studentB)
      await studentBPage.goto(questionUrl)

      // Cast upvote on the Question
      const questionUpvote = studentBPage.getByTestId(
        `upvote-button-${questionId}`
      )
      const questionDownvote = studentBPage.getByTestId(
        `downvote-button-${questionId}`
      )
      const questionScore = studentBPage.getByTestId(`vote-score-${questionId}`)

      await expect(questionScore).toHaveText("0")
      await questionUpvote.click()
      await expect(questionScore).toHaveText("1")
      await expect(questionUpvote).toHaveAttribute("aria-pressed", "true")

      // Toggle upvote off
      await questionUpvote.click()
      await expect(questionScore).toHaveText("0")
      await expect(questionUpvote).toHaveAttribute("aria-pressed", "false")

      // Switch to downvote, then back to upvote
      await questionDownvote.click()
      await expect(questionScore).toHaveText("-1")
      await expect(questionDownvote).toHaveAttribute("aria-pressed", "true")

      await questionUpvote.click()
      await expect(questionScore).toHaveText("1")
      await expect(questionUpvote).toHaveAttribute("aria-pressed", "true")

      // Student B posts an Answer
      await studentBPage.getByTestId("answer-body-input").fill(answerBody)
      await studentBPage.getByTestId("submit-answer-button").click()

      const answerCard = studentBPage
        .getByTestId("answers-list")
        .locator('article[data-testid^="answer-card-"]')
        .first()
      await expect(answerCard).toBeVisible()
      await expect(answerCard).toContainText(answerBody)

      const answerCardTestId = await answerCard.getAttribute("data-testid")
      answerId = (answerCardTestId ?? "").replace("answer-card-", "")
      expect(answerId.length).toBeGreaterThan(0)

      // Cast upvote on the Answer
      const answerUpvote = studentBPage.getByTestId(`upvote-button-${answerId}`)
      const answerScore = studentBPage.getByTestId(`vote-score-${answerId}`)
      await answerUpvote.click()
      await expect(answerScore).toHaveText("1")
      await expect(answerUpvote).toHaveAttribute("aria-pressed", "true")

      // Student B must not see the Accept Answer control
      await expect(
        studentBPage.getByTestId(`accept-button-${answerId}`)
      ).toHaveCount(0)

      // API also rejects Student B trying to mark an Accepted Answer
      const forbiddenAccept = await studentBPage.request.post(
        `/api/questions/${questionId}/accept`,
        {
          data: { answerId },
        }
      )
      expect(forbiddenAccept.status()).toBe(403)
    } finally {
      await studentBContext.close()
    }

    // Student A reloads the Question, sees Vote scores and Answer, and accepts it
    await page.reload()
    await expect(page.getByTestId(`vote-score-${questionId}`)).toHaveText("1")
    await expect(page.getByTestId(`vote-score-${answerId}`)).toHaveText("1")
    await expect(page.getByTestId(`answer-body-${answerId}`)).toContainText(
      answerBody
    )

    const acceptButton = page.getByTestId(`accept-button-${answerId}`)
    await expect(acceptButton).toBeVisible()
    await acceptButton.click()

    await expect(page.getByTestId(`accepted-badge-${answerId}`)).toBeVisible()
    await expect(page.getByTestId(`answer-card-${answerId}`)).toHaveAttribute(
      "data-accepted",
      "true"
    )

    // Full page reload confirms Accepted Answer persists in the database
    await page.reload()
    await expect(page.getByTestId(`accepted-badge-${answerId}`)).toBeVisible()
    await expect(page.getByTestId(`answer-card-${answerId}`)).toHaveAttribute(
      "data-accepted",
      "true"
    )
  })
})
