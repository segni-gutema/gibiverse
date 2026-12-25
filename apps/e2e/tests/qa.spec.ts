import crypto from "node:crypto"
import { selectSeededCourse } from "../support/content.js"
import { expect, test } from "../support/fixtures.js"
import { signInStudentViaUi } from "../support/student.js"

const SAMPLE_QUESTION_BODY = `## Markdown heading

Plain **bold**, *italic*, ~~strike~~, and inline math $E = mc^2$.

$$
\\frac{a}{b}
$$

| Column | Value |
| --- | --- |
| A | 1 |

\`\`\`ts
const answer = 42
\`\`\`

> quoted text

- first item
- [x] done item

[Safe link](https://example.com)

<script>window.__questionXss = true</script>
<img src="https://example.com/tracker.png" alt="tracker" />`

const SAMPLE_ANSWER_BODY = `### Answer heading

Use **strong emphasis** with $\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}$.

\`\`\`js
return n * (n + 1) / 2
\`\`\`

<script>window.__answerXss = true</script>
<img src="https://example.com/answer-tracker.png" alt="tracker" />`

test.describe("Q&A Markdown/LaTeX, sanitization, and dedicated Ask/Answer flows", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-chromium",
      "Q&A write journeys run on desktop-chromium"
    )
  })

  test("Student asks a Question from the dedicated /questions/ask page and sees sanitized RSC Markdown/LaTeX", async ({
    page,
    seedStudent,
  }) => {
    const uniqueId = crypto.randomUUID().slice(0, 8)
    const questionTitle = `E2E Markdown Question ${uniqueId}`
    const student = await seedStudent()
    await signInStudentViaUi(page, student)

    await page.goto("/questions/ask")
    await expect(
      page.getByRole("heading", { name: "Ask a Question" })
    ).toBeVisible()
    const form = page.getByTestId("ask-question-form")
    await expect(form).toBeVisible()
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await expect(page.getByTestId("department-combobox")).toHaveCount(0)
    await expect(form.getByText(/literal currency dollar sign/i)).toBeVisible()
    await expect(
      form.getByRole("button", { name: "Display math" })
    ).toBeVisible()

    await selectSeededCourse(page)
    await form.getByLabel("Title").fill(questionTitle)
    await form.getByLabel("Question body").fill(SAMPLE_QUESTION_BODY)

    // Lazy-loaded preview renders KaTeX before posting.
    await form.getByRole("tab", { name: /preview/i }).click()
    const preview = form.getByTestId("question-preview-pane")
    await expect(preview.locator(".katex").first()).toBeVisible()
    await expect(preview.locator("table")).toBeVisible()
    await expect(preview.locator("img")).toHaveCount(0)

    await form.getByRole("tab", { name: /write/i }).click()
    await form.getByRole("button", { name: "Post Question" }).click()

    await page.waitForURL(/\/questions$/)
    await page.getByRole("link", { name: questionTitle }).click()
    await page.waitForURL(/\/questions\/[^/]+$/)

    await expect(
      page.getByRole("heading", { name: questionTitle, level: 1 })
    ).toBeVisible()
    const body = page.getByTestId("question-body")
    await expect(
      body.getByRole("heading", { name: "Markdown heading" })
    ).toBeVisible()
    await expect(body.locator("strong").first()).toHaveText("bold")
    await expect(body.locator("del").first()).toHaveText("strike")
    await expect(body.locator("table")).toBeVisible()
    await expect(body.locator("code.language-ts")).toContainText(
      "const answer = 42"
    )
    await expect(body.locator("blockquote")).toContainText("quoted text")
    await expect(body.locator(".katex").first()).toBeVisible()
    await expect(body.locator(".katex-display").first()).toBeVisible()
    await expect(body.locator('a[href="https://example.com"]')).toHaveAttribute(
      "target",
      "_blank"
    )
    await expect(body.locator('a[href="https://example.com"]')).toHaveAttribute(
      "rel",
      "noopener noreferrer"
    )
    await expect(body.locator("img")).toHaveCount(0)
    await expect(body.locator("script")).toHaveCount(0)
    expect(
      await page.evaluate(() =>
        Boolean((window as Window & { __questionXss?: boolean }).__questionXss)
      )
    ).toBe(false)

    // Catalog cards strip Markdown/math syntax into readable plain text.
    await page.goto("/questions")
    const card = page
      .locator('[data-testid^="question-card-"]')
      .filter({ hasText: questionTitle })
    await expect(card).toBeVisible()
    await expect(card).toContainText(
      "Plain bold, italic, strike, and inline math"
    )
    const cardText = await card.textContent()
    expect(cardText).not.toContain("**")
    expect(cardText).not.toContain("$$")
    expect(cardText).not.toContain("\\frac")
  })

  test("Student posts an Answer with Markdown/LaTeX and sees sanitized rendered Answer", async ({
    page,
    seedStudent,
  }) => {
    const uniqueId = crypto.randomUUID().slice(0, 8)
    const questionTitle = `E2E Answer Target ${uniqueId}`
    const student = await seedStudent()
    await signInStudentViaUi(page, student)

    const createRes = await page.request.post("/api/questions", {
      data: {
        courseId: "course_cs201",
        title: questionTitle,
        body: "Testing Markdown and LaTeX Answer rendering.",
      },
    })
    expect(createRes.ok()).toBe(true)
    const createdQuestion = (await createRes.json()) as { id: string }

    await page.goto(`/questions/${createdQuestion.id}`)
    await expect(
      page.getByRole("heading", { name: questionTitle })
    ).toBeVisible()

    const composer = page.getByTestId("answer-composer-form")
    await expect(
      composer.getByText(/literal currency dollar sign/i)
    ).toBeVisible()
    await composer.getByTestId("answer-body-input").fill(SAMPLE_ANSWER_BODY)

    await composer.getByTestId("tab-preview").click()
    await expect(
      composer.getByTestId("answer-preview-pane").locator(".katex").first()
    ).toBeVisible()
    await expect(
      composer.getByTestId("answer-preview-pane").locator("img")
    ).toHaveCount(0)

    await composer.getByTestId("tab-write").click()
    await composer.getByTestId("submit-answer-button").click()

    await expect(page.getByTestId("answers-list")).toContainText(
      "Answer heading"
    )
    const answerBody = page
      .locator('[data-testid^="answer-body-"]')
      .filter({ hasText: "Answer heading" })
    await expect(answerBody.locator("strong").first()).toHaveText(
      "strong emphasis"
    )
    await expect(answerBody.locator(".katex").first()).toBeVisible()
    await expect(answerBody.locator("pre")).toContainText(
      "return n * (n + 1) / 2"
    )
    await expect(answerBody.locator("img")).toHaveCount(0)
    await expect(answerBody.locator("script")).toHaveCount(0)
    expect(
      await page.evaluate(() =>
        Boolean((window as Window & { __answerXss?: boolean }).__answerXss)
      )
    ).toBe(false)
  })
})

test.describe("Q&A Attachment upload, gallery, lightbox, and card count", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-chromium",
      "Q&A Attachment journey runs on desktop-chromium"
    )
  })

  test("Student uploads images to a Question, sees the card count pill, detail gallery, and keyboard lightbox", async ({
    page,
    seedStudent,
  }) => {
    const uniqueId = crypto.randomUUID().slice(0, 8)
    const questionTitle = `E2E Attachment Question ${uniqueId}`
    const student = await seedStudent()
    await signInStudentViaUi(page, student)

    await page.goto("/questions/ask")
    const form = page.getByTestId("ask-question-form")
    await expect(form).toBeVisible()
    await selectSeededCourse(page)
    await form.getByLabel("Title").fill(questionTitle)
    await form
      .getByLabel("Question body")
      .fill("Here are two diagrams for the circuit question.")

    const pngBuffer = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64"
    )
    await form.getByTestId("attachment-file-input").setInputFiles([
      {
        name: "diagram-one.png",
        mimeType: "image/png",
        buffer: pngBuffer,
      },
      {
        name: "diagram-two.png",
        mimeType: "image/png",
        buffer: pngBuffer,
      },
    ])

    await expect(form.getByTestId("attachment-chip-0")).toBeVisible()
    await expect(form.getByTestId("attachment-chip-1")).toBeVisible()
    await expect(form.locator('[aria-label="Uploading image"]')).toHaveCount(0)
    await expect(form.getByTestId("attachment-add-tile")).toBeVisible()

    await form
      .getByRole("button", { name: "Select image 1: diagram-one.png" })
      .click()
    await form.getByTestId("attachment-alt-input").fill("First diagram")
    await form
      .getByRole("button", { name: "Select image 2: diagram-two.png" })
      .click()
    await form.getByTestId("attachment-alt-input").fill("Second diagram")

    await form.getByRole("button", { name: "Post Question" }).click()
    await page.waitForURL(/\/questions$/)

    const card = page
      .locator('[data-testid^="question-card-"]')
      .filter({ hasText: questionTitle })
    await expect(card).toBeVisible()
    const countPill = card.locator(
      '[data-testid^="question-card-attachment-count-"]'
    )
    await expect(countPill).toContainText("2")
    await expect(card.locator("img")).toHaveCount(0)

    await card.getByRole("link", { name: questionTitle }).click()
    await page.waitForURL(/\/questions\/[^/]+$/)

    const gallery = page.getByTestId("question-attachment-gallery")
    await expect(gallery.getByTestId("attachment-image-0")).toBeVisible()
    await expect(gallery.getByTestId("attachment-image-1")).toBeVisible()
    await expect(gallery.getByText("First diagram")).toBeVisible()
    await expect(gallery.getByText("Second diagram")).toBeVisible()

    await gallery.getByTestId("attachment-open-0").click()
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()
    await expect(dialog.getByTestId("lightbox-image")).toHaveAttribute(
      "src",
      /\/api\/files\//
    )
    await expect(dialog.getByText("1 / 2")).toBeVisible()
    await expect(dialog.getByTestId("lightbox-caption")).toHaveText(
      "First diagram"
    )
    const originalLink = dialog.getByTestId("lightbox-open-original")
    const firstHref = await originalLink.getAttribute("href")
    expect(firstHref).toBeTruthy()
    expect(firstHref).toContain("disposition=inline")

    await page.keyboard.press("ArrowRight")
    await expect(dialog.getByText("2 / 2")).toBeVisible()
    await expect(dialog.getByTestId("lightbox-caption")).toHaveText(
      "Second diagram"
    )
    await expect(dialog.getByTestId("lightbox-image")).toHaveAttribute(
      "src",
      /diagram-two\.png/
    )
    await page.keyboard.press("ArrowLeft")
    await expect(dialog.getByText("1 / 2")).toBeVisible()

    const downloadRes = await page.request.get(firstHref!)
    expect(downloadRes.status()).toBe(200)
    expect(downloadRes.headers()["content-type"]).toBe("image/png")
    expect(Buffer.from(await downloadRes.body())).toEqual(pngBuffer)

    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog")).toHaveCount(0)
  })
})
