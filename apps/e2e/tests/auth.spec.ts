import { expect, test } from "../support/fixtures.js"
import {
  fetchResetPasswordUrl,
  signInStudentViaUi,
  signOutStudentViaUi,
  signUpStudentViaUi,
} from "../support/student.js"

test.describe("Student authentication flows", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-chromium",
      "Auth lifecycle tests run on desktop-chromium"
    )
  })

  test("Student can sign up, sign out, and sign back in", async ({
    page,
    studentCredentials,
  }) => {
    await signUpStudentViaUi(page, studentCredentials)

    await expect(page.getByTestId("student-avatar-trigger")).toBeVisible()
    await page.getByTestId("student-avatar-trigger").click()
    await expect(page.getByTestId("student-avatar-menu")).toContainText(
      studentCredentials.email
    )
    await page.keyboard.press("Escape")

    await signOutStudentViaUi(page)
    await expect(page.getByRole("link", { name: "Sign In" })).toBeVisible()

    await signInStudentViaUi(page, studentCredentials)
    await expect(page.getByTestId("student-avatar-trigger")).toBeVisible()
  })

  test("Unverified Student sign-in is blocked with resend prompt", async ({
    page,
    studentCredentials,
  }) => {
    await page.goto("/sign-up")
    await page.getByLabel("Full name").fill(studentCredentials.name)
    await page.getByLabel("Email address").fill(studentCredentials.email)
    await page.getByLabel("Password").fill(studentCredentials.password)
    await page.getByRole("button", { name: "Register as Student" }).click()
    await expect(
      page.getByRole("heading", { name: "Check your email" })
    ).toBeVisible()

    await page.goto("/sign-in")
    await page.getByLabel("Email address").fill(studentCredentials.email)
    await page.getByLabel("Password").fill(studentCredentials.password)
    await page
      .getByRole("main")
      .getByRole("button", { name: "Sign In" })
      .click()

    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      /verify your email address/i
    )
    await expect(
      page.getByRole("button", { name: /resend verification email/i })
    ).toBeVisible()
    await expect(page).toHaveURL(/\/sign-in/)
  })

  test("Student registration shows generic confirmation for duplicate email", async ({
    page,
    seedStudent,
  }) => {
    const existingStudent = await seedStudent()

    await page.goto("/sign-up")
    await page.getByLabel("Full name").fill("Duplicate Student")
    await page.getByLabel("Email address").fill(existingStudent.email)
    await page.getByLabel("Password").fill(existingStudent.password)
    await page.getByRole("button", { name: "Register as Student" }).click()

    await expect(
      page.getByRole("heading", { name: "Check your email" })
    ).toBeVisible()
    await expect(page.getByTestId("student-avatar-trigger")).toHaveCount(0)
  })

  test("Google OAuth sign-in initiates redirect to accounts.google.com", async ({
    page,
  }) => {
    let interceptedOAuthUrl: string | null = null

    await page.route("https://accounts.google.com/**", async (route) => {
      interceptedOAuthUrl = route.request().url()
      await route.abort()
    })

    await page.goto("/sign-in")
    await page.getByTestId("google-signin-button").click()

    await expect
      .poll(() => interceptedOAuthUrl)
      .toContain("https://accounts.google.com/")
  })

  test("Student can reset password via email link and existing sessions are revoked", async ({
    page,
    browser,
    seedStudent,
  }) => {
    const student = await seedStudent()
    const newPassword = `${student.password}-New!`

    // Create a pre-existing session in a separate browser context
    const existingContext = await browser.newContext()
    const existingPage = await existingContext.newPage()
    try {
      await signInStudentViaUi(existingPage, student)
      await expect(
        existingPage.getByTestId("student-avatar-trigger")
      ).toBeVisible()

      // Request password reset from /sign-in -> /forgot-password
      await page.goto("/sign-in")
      await page.getByRole("link", { name: "Forgot password?" }).click()
      await expect(page).toHaveURL(/\/forgot-password/)

      await page.getByLabel("Email address").fill(student.email)
      await page.getByRole("button", { name: "Send reset link" }).click()
      await expect(
        page.getByRole("heading", { name: "Check your email" })
      ).toBeVisible()

      // Follow the reset link captured in the email sink
      const resetUrl = await fetchResetPasswordUrl(page, student.email)
      await page.goto(resetUrl)
      await expect(page).toHaveURL(/\/reset-password\?token=/)

      await page.getByLabel("New password").fill(newPassword)
      await page.getByRole("button", { name: "Reset password" }).click()

      await expect(page).toHaveURL(/\/sign-in\?reset=success/)
      await expect(page.getByRole("main").getByRole("status")).toContainText(
        /password has been reset/i
      )

      // Pre-existing session must be revoked
      await existingPage.reload()
      await expect(
        existingPage.getByRole("link", { name: "Sign In" })
      ).toBeVisible()

      // Sign in with new password succeeds
      await page.getByLabel("Email address").fill(student.email)
      await page.getByLabel("Password").fill(newPassword)
      await page
        .getByRole("main")
        .getByRole("button", { name: "Sign In" })
        .click()
      await page.waitForURL((url) => url.pathname === "/")
      await expect(page.getByTestId("student-avatar-trigger")).toBeVisible()
    } finally {
      await existingContext.close()
    }
  })

  test("Invalid password reset token shows clear error linking to /forgot-password", async ({
    page,
  }) => {
    await page.goto(
      "/api/auth/reset-password/invalid-token-e2e?callbackURL=%2Freset-password"
    )
    await expect(page).toHaveURL(/\/reset-password\?error=INVALID_TOKEN/)
    await expect(
      page.getByRole("heading", { name: /invalid or expired/i })
    ).toBeVisible()
    await page.getByRole("button", { name: "Request a new reset link" }).click()
    await expect(page).toHaveURL(/\/forgot-password/)
  })
})
