import { getDbPool } from "../support/db.js"
import { expect, test } from "../support/fixtures.js"
import { signInStudentViaUi } from "../support/student.js"

test.describe("Dashboard shell and Account Settings (desktop)", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-chromium",
      "Desktop account tests run on desktop-chromium"
    )
  })

  test("unauthenticated visitor to /dashboard and /dashboard/account redirects to /sign-in", async ({
    page,
  }) => {
    await page.goto("/dashboard")
    await expect(page).toHaveURL(/\/sign-in\?callbackUrl=%2Fdashboard/)

    await page.goto("/dashboard/account")
    await expect(page).toHaveURL(
      /\/sign-in\?callbackUrl=%2Fdashboard%2Faccount/
    )
  })

  test("User navigates via Header menu, updates name, deletes account, and content survives as Deleted User", async ({
    page,
    seedStudent,
  }) => {
    const author = await seedStudent({ name: "Original Author" })
    await signInStudentViaUi(page, author)

    const title = `Surviving E2E Question ${Date.now()}`
    const createRes = await page.request.post("/api/questions", {
      data: {
        title,
        body: "This question must remain readable after deletion.",
        courseId: "course_cs201",
      },
    })
    expect(
      createRes.ok(),
      `Expected POST /api/questions to succeed (${createRes.status()})`
    ).toBe(true)
    const createdQuestion = (await createRes.json()) as { id: string }

    try {
      // Open Header avatar menu -> Contributions -> Account Settings
      await page.getByTestId("student-avatar-trigger").click()
      await expect(page.getByTestId("header-contributions-link")).toBeVisible()
      await expect(
        page.getByTestId("header-account-settings-link")
      ).toBeVisible()
      await page.getByTestId("header-contributions-link").click()
      await expect(page).toHaveURL(/\/dashboard$/)
      await expect(page.getByTestId("dashboard-desktop-rail")).toBeVisible()

      // Navigate to Account Settings via desktop rail
      await page
        .getByTestId("dashboard-desktop-rail")
        .getByRole("link", { name: "Account Settings" })
        .click()
      await expect(page).toHaveURL(/\/dashboard\/account$/)

      // Update display name
      const nameInput = page.getByLabel("Display Name")
      await nameInput.fill("Renamed Author")
      await page.getByRole("button", { name: "Save Name" }).click()
      await expect(page.getByTestId("identity-notice")).toContainText(
        "Display name updated."
      )

      // Delete account using password confirmation
      await page.getByTestId("open-delete-account-button").click()
      await expect(page.getByTestId("delete-account-dialog")).toBeVisible()
      await page.getByLabel("Confirm Current Password").fill(author.password)
      await page.getByTestId("confirm-delete-account-button").click()

      await expect(page).toHaveURL((url) => url.pathname === "/")

      // Verify authored Question remains published as "Deleted User"
      await page.goto(`/questions/${createdQuestion.id}`)
      await expect(page.getByTestId("question-main-article")).toContainText(
        "Deleted User"
      )
      await expect(page.getByRole("heading", { name: title })).toBeVisible()
    } finally {
      await getDbPool().query("DELETE FROM question WHERE id = $1", [
        createdQuestion.id,
      ])
    }
  })
})

test.describe("Dashboard shell (mobile)", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile-chromium",
      "Mobile dashboard drawer tests run on mobile-chromium"
    )
  })

  test("mobile Header drawer and dashboard slide-over drawer work with zero horizontal overflow", async ({
    page,
    seedStudent,
  }) => {
    const student = await seedStudent({ name: "Mobile Student" })
    await signInStudentViaUi(page, student)

    // Header mobile menu includes Contributions and Account Settings
    await page.getByRole("button", { name: "Toggle navigation menu" }).click()
    await expect(page.getByTestId("mobile-contributions-link")).toBeVisible()
    await expect(page.getByTestId("mobile-account-settings-link")).toBeVisible()
    await page.getByTestId("mobile-contributions-link").click()

    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByTestId("dashboard-mobile-subheader")).toBeVisible()

    const hasOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    )
    expect(hasOverflow).toBe(false)

    // Open dashboard slide-over drawer
    await page.getByTestId("dashboard-mobile-menu-trigger").click()
    await expect(page.getByTestId("dashboard-drawer-identity")).toContainText(
      "Mobile Student"
    )
    await expect(page.getByTestId("dashboard-quick-create")).toContainText(
      "Upload Course Material"
    )
    await expect(page.getByTestId("dashboard-quick-create")).toContainText(
      "Ask Question"
    )

    // Navigate to Account Settings from drawer
    await page
      .getByTestId("dashboard-mobile-drawer")
      .getByRole("link", { name: "Account Settings" })
      .click()
    await expect(page).toHaveURL(/\/dashboard\/account$/)
    await expect(page.getByTestId("account-identity-section")).toBeVisible()
    await expect(page.getByTestId("account-danger-section")).toBeVisible()

    const accountOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    )
    expect(accountOverflow).toBe(false)
  })
})
