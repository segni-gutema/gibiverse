import crypto from "node:crypto"
import { expect, type Page } from "@playwright/test"

export type StudentCredentials = {
  name: string
  email: string
  password: string
}

export function createStudentCredentials(
  overrides: Partial<StudentCredentials> = {}
): StudentCredentials {
  const uniqueId = crypto.randomUUID().slice(0, 8)
  return {
    name: overrides.name ?? `E2E Student ${uniqueId}`,
    email: overrides.email ?? `e2e-student-${uniqueId}@university.edu`,
    password: overrides.password ?? `Pass!${uniqueId}9`,
  }
}

export async function fetchVerificationUrl(
  page: Page,
  email: string
): Promise<string> {
  let verificationUrl: string | null = null

  await expect
    .poll(
      async () => {
        const res = await page.request.get(
          `/api/test-emails?to=${encodeURIComponent(email)}`
        )
        if (!res.ok()) return null
        const body = (await res.json()) as {
          emails?: Array<{ text?: string }>
        }
        const messages = body.emails ?? []
        const latest = messages[messages.length - 1]
        const match = latest?.text?.match(/https?:\/\/\S+verify-email\S*/)
        verificationUrl = match?.[0] ?? null
        return verificationUrl
      },
      { timeout: 10_000 }
    )
    .toBeTruthy()

  return verificationUrl!
}

export async function fetchResetPasswordUrl(
  page: Page,
  email: string
): Promise<string> {
  let resetUrl: string | null = null

  await expect
    .poll(
      async () => {
        const res = await page.request.get(
          `/api/test-emails?to=${encodeURIComponent(email)}`
        )
        if (!res.ok()) return null
        const body = (await res.json()) as {
          emails?: Array<{ text?: string }>
        }
        const messages = body.emails ?? []
        const latest = messages[messages.length - 1]
        const match = latest?.text?.match(/https?:\/\/\S+reset-password\/\S*/)
        resetUrl = match?.[0] ?? null
        return resetUrl
      },
      { timeout: 10_000 }
    )
    .toBeTruthy()

  return resetUrl!
}

export async function signUpStudentViaUi(
  page: Page,
  student: StudentCredentials
): Promise<void> {
  await page.goto("/sign-up")
  await page.getByLabel("Full name").fill(student.name)
  await page.getByLabel("Email address").fill(student.email)
  await page.getByLabel("Password").fill(student.password)
  await page.getByRole("button", { name: "Register as Student" }).click()
  await expect(
    page.getByRole("heading", { name: "Check your email" })
  ).toBeVisible()

  const verifyUrl = await fetchVerificationUrl(page, student.email)
  await page.goto(verifyUrl)
  await page.waitForURL((url) => url.pathname === "/")
}

export async function signInStudentViaUi(
  page: Page,
  student: Pick<StudentCredentials, "email" | "password">
): Promise<void> {
  await page.goto("/sign-in")
  await page.getByLabel("Email address").fill(student.email)
  await page.getByLabel("Password").fill(student.password)
  await page.getByRole("main").getByRole("button", { name: "Sign In" }).click()
  await page.waitForURL((url) => url.pathname === "/")
}

export async function signOutStudentViaUi(page: Page): Promise<void> {
  const menu = page.getByTestId("student-avatar-menu")
  if (!(await menu.isVisible())) {
    await page.getByTestId("student-avatar-trigger").click()
  }
  await expect(menu).toBeVisible()
  await page.getByTestId("sign-out-button").click()
  await expect(page.getByTestId("student-avatar-trigger")).toHaveCount(0)
}
