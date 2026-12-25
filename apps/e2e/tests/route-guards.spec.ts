import { expect, test } from "../support/fixtures.js"
import { signInStudentViaUi } from "../support/student.js"

test.describe("Route guards", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-chromium",
      "Route guard tests run on desktop-chromium"
    )
  })

  test("unauthenticated Student accessing /course-materials/upload redirects to /sign-in with callbackUrl and returns after sign-in", async ({
    page,
    seedStudent,
  }) => {
    const student = await seedStudent()

    await page.goto("/course-materials/upload")
    await expect(page).toHaveURL(
      /\/sign-in\?callbackUrl=%2Fcourse-materials%2Fupload/
    )

    await page.getByLabel("Email address").fill(student.email)
    await page.getByLabel("Password").fill(student.password)
    await page
      .getByRole("main")
      .getByRole("button", { name: "Sign In" })
      .click()

    await expect(page).toHaveURL(/\/course-materials\/upload/)
  })

  test("unauthenticated Student accessing /questions/ask redirects to /sign-in with callbackUrl", async ({
    page,
  }) => {
    await page.goto("/questions/ask")
    await expect(page).toHaveURL(/\/sign-in\?callbackUrl=%2Fquestions%2Fask/)
  })

  test("authenticated Student visiting /sign-in or /sign-up redirects to /", async ({
    page,
    seedStudent,
  }) => {
    const student = await seedStudent()
    await signInStudentViaUi(page, student)

    await page.goto("/sign-in")
    await expect(page).toHaveURL((url) => url.pathname === "/")

    await page.goto("/sign-up")
    await expect(page).toHaveURL((url) => url.pathname === "/")
  })

  test("/forgot-password and /reset-password stay public for unauthenticated and authenticated Students", async ({
    page,
    seedStudent,
  }) => {
    await page.goto("/forgot-password")
    await expect(page).toHaveURL(/\/forgot-password/)
    await page.goto("/reset-password?error=INVALID_TOKEN")
    await expect(page).toHaveURL(/\/reset-password\?error=INVALID_TOKEN/)

    const student = await seedStudent()
    await signInStudentViaUi(page, student)

    await page.goto("/forgot-password")
    await expect(page).toHaveURL(/\/forgot-password/)
    await page.goto("/reset-password?error=INVALID_TOKEN")
    await expect(page).toHaveURL(/\/reset-password\?error=INVALID_TOKEN/)
  })
})
