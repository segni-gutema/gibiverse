import { expect, test } from "../support/fixtures.js"

test.describe("Course discovery and platform search", () => {
  test("Course Directory filters by search and Department, then resets", async ({
    page,
  }) => {
    await page.goto("/courses")

    await expect(
      page.getByRole("heading", { name: "Course Directory" })
    ).toBeVisible()
    await expect(page.getByTestId("course-card-CS201")).toBeVisible()
    await expect(page.getByTestId("course-card-MA101")).toBeVisible()

    // Department is disabled until a University is selected
    await expect(page.getByTestId("department-combobox-trigger")).toBeDisabled()

    await page.getByTestId("university-combobox-trigger").click()
    await page
      .getByTestId("university-combobox-option-uni_gibiverse_demo")
      .click()
    await expect(page).toHaveURL(/universityId=uni_gibiverse_demo/)
    await expect(page.getByTestId("department-combobox-trigger")).toBeEnabled()

    await page.getByTestId("department-combobox-trigger").click()
    await page.getByTestId("department-combobox-option-dept_math").click()

    await expect(page.getByTestId("course-card-MA101")).toBeVisible()
    await expect(page.getByTestId("course-card-MA201")).toBeVisible()
    await expect(page.getByTestId("course-card-CS201")).toHaveCount(0)

    // Reset filters
    await page.getByTestId("reset-filters-button").click()
    await expect(page.getByTestId("course-card-CS201")).toBeVisible()
    await expect(page.getByTestId("department-combobox-trigger")).toBeDisabled()

    // Filter by search query (sort defaults to Relevance while q is active)
    await page.getByTestId("course-search-input").fill("Linear Algebra")
    await expect(page).toHaveURL(/sort=relevance/)
    await expect(page.getByTestId("course-card-MA201")).toBeVisible()
    await expect(page.getByTestId("course-card-CS201")).toHaveCount(0)
    await expect(page.getByTestId("sort-select")).toContainText("Relevance")
  })

  test("Course details hub navigation and tabs work for CS201", async ({
    page,
  }) => {
    await page.goto("/courses")
    await page.getByTestId("course-card-CS201").click()

    await expect(page).toHaveURL(/\/courses\/course_cs201/)
    await expect(
      page.getByRole("heading", { name: "CS201", exact: true })
    ).toBeVisible()
    await expect(page.getByText("Data Structures")).toBeVisible()

    await expect(page.getByTestId("header-materials-counter")).toBeVisible()
    await expect(page.getByTestId("header-qa-counter")).toBeVisible()

    // Switch between Course Materials and Academic Q&A tabs
    await page.getByTestId("tab-qa").click()
    await expect(page.getByTestId("tab-qa")).toBeVisible()

    await page.getByTestId("tab-materials").click()
    await expect(page.getByTestId("type-filter-all")).toBeVisible()

    // Navigate back to Course Directory
    await page.getByTestId("back-to-courses-link").click()
    await expect(page).toHaveURL(/\/courses$/)
  })

  test("Platform Search finds seeded Course and supports tab switching and Department filter", async ({
    page,
  }) => {
    await page.goto("/search")

    await expect(
      page.getByRole("heading", { name: "Platform Search" })
    ).toBeVisible()

    await page.getByTestId("search-page-input").fill("CS201")
    await page.getByRole("button", { name: "Search" }).click()

    await expect(page).toHaveURL(/\/search\?q=CS201/)
    await expect(page.getByTestId("search-course-card-CS201")).toBeVisible()

    // Switch to Courses tab and apply Department filter
    await page.getByTestId("tab-courses").click()
    await expect(page).toHaveURL(/type=courses/)
    await expect(page).toHaveURL(/page=1/)
    await expect(page.getByTestId("search-course-card-CS201")).toBeVisible()
    await expect(page.getByTestId("search-course-sort-filters")).toContainText(
      "Relevance"
    )

    await page.getByTestId("university-combobox-trigger").click()
    await page
      .getByTestId("university-combobox-option-uni_gibiverse_demo")
      .click()
    await expect(page).toHaveURL(/universityId=uni_gibiverse_demo/)
    await expect(page.getByTestId("department-combobox-trigger")).toBeEnabled()

    await page.getByTestId("department-combobox-trigger").click()
    await page.getByTestId("department-combobox-option-dept_cs").click()
    await expect(page).toHaveURL(/departmentId=dept_cs/)
    await expect(page.getByTestId("search-course-card-CS201")).toBeVisible()

    await page.getByTestId("reset-filters-button").click()
    await expect(page).not.toHaveURL(/departmentId=/)
    await expect(page.getByTestId("department-combobox-trigger")).toBeDisabled()

    // Switching tabs resets tab-specific filters back to ?q=...&type=<tab>&page=1
    await page.getByTestId("tab-questions").click()
    await expect(page).toHaveURL(/\/search\?q=CS201&type=questions&page=1$/)
  })

  test("Home Overview displays Recent Questions without vote or social copy", async ({
    page,
  }) => {
    await page.goto("/")

    await expect(
      page.getByRole("heading", { name: "Recent Questions" })
    ).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "Recent Course Materials" })
    ).toBeVisible()
    await expect(page.getByText(/most voted|upvote|downvote/i)).toHaveCount(0)
  })

  test("Course Materials catalog syncs type and sort filters cleanly without cursor", async ({
    page,
  }) => {
    await page.goto("/course-materials")

    await expect(
      page.getByRole("heading", { name: "Course Materials", exact: true })
    ).toBeVisible()

    await page.getByRole("button", { name: "Lecture Notes" }).click()
    await expect(page).toHaveURL(/courseMaterialType=notes/)
    await expect(page).not.toHaveURL(/cursor=/)

    await page.getByRole("button", { name: "Oldest" }).click()
    await expect(page).toHaveURL(/sort=oldest/)
    await expect(page).not.toHaveURL(/cursor=/)

    // Reload preserves filter and sort state from SSR searchParams
    await page.reload()
    await expect(
      page.getByRole("button", { name: "Lecture Notes" })
    ).toHaveAttribute("aria-pressed", "true")
    await expect(page.getByRole("button", { name: "Oldest" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
  })

  test("Questions catalog toggles Unanswered and Oldest with clean URL syncing", async ({
    page,
  }) => {
    await page.goto("/questions")

    await expect(
      page.getByRole("heading", { name: "Course Q&A" })
    ).toBeVisible()

    await page.getByTestId("question-unanswered-toggle").click()
    await expect(page).toHaveURL(/unanswered=true/)
    await expect(page).not.toHaveURL(/cursor=/)

    await page.getByRole("button", { name: "Oldest" }).click()
    await expect(page).toHaveURL(/sort=oldest/)
    await expect(page).not.toHaveURL(/cursor=/)

    // Reload preserves filter and sort state from SSR searchParams
    await page.reload()
    await expect(
      page.getByTestId("question-unanswered-toggle")
    ).toHaveAttribute("aria-pressed", "true")
    await expect(page.getByRole("button", { name: "Oldest" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
  })
})
