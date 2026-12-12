import type { Page } from "@playwright/test"
import { expect, test } from "../support/fixtures.js"

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const hasOverflow = await page.evaluate(() => {
    return (
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth
    )
  })
  expect(
    hasOverflow,
    "Expected zero horizontal overflow on mobile viewport"
  ).toBe(false)
}

test.describe("Mobile navigation and responsive smoke checks", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile-chromium",
      "Mobile navigation suite runs on mobile-chromium"
    )
  })

  test("mobile drawer opens, closes on navigation, and keeps zero horizontal overflow", async ({
    page,
  }) => {
    await page.goto("/")
    await expectNoHorizontalOverflow(page)

    const menuButton = page.getByRole("button", {
      name: "Toggle navigation menu",
    })
    await expect(menuButton).toBeVisible()
    await expect(menuButton).toHaveAttribute("aria-expanded", "false")

    await menuButton.click()
    await expect(menuButton).toHaveAttribute("aria-expanded", "true")

    const mobileNav = page.getByRole("navigation", {
      name: "Mobile Navigation",
    })
    await expect(mobileNav).toBeVisible()
    await expect(mobileNav.getByRole("link", { name: "Courses" })).toBeVisible()
    await expect(
      mobileNav.getByRole("link", { name: "Course Materials" })
    ).toBeVisible()
    await expect(mobileNav.getByRole("link", { name: "Q&A" })).toBeVisible()

    // Navigate to Courses via mobile drawer
    await mobileNav.getByRole("link", { name: "Courses" }).click()
    await expect(page).toHaveURL(/\/courses$/)
    await expect(menuButton).toHaveAttribute("aria-expanded", "false")
    await expectNoHorizontalOverflow(page)
  })

  test("mobile drawer search navigates to /search without horizontal overflow", async ({
    page,
  }) => {
    await page.goto("/")

    const menuButton = page.getByRole("button", {
      name: "Toggle navigation menu",
    })
    await menuButton.click()

    const mobileSearchInput = page.locator(
      '[data-testid="header-search-input"]:visible'
    )
    await expect(mobileSearchInput).toBeVisible()
    await mobileSearchInput.fill("CS201")
    await mobileSearchInput.press("Enter")

    await expect(page).toHaveURL(/\/search\?q=CS201/)
    await expect(menuButton).toHaveAttribute("aria-expanded", "false")
    await expectNoHorizontalOverflow(page)
  })

  test("Course details hub has zero horizontal overflow on mobile", async ({
    page,
  }) => {
    await page.goto("/courses/course_cs201")
    await expect(
      page.getByRole("heading", { name: "CS201", exact: true })
    ).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })
})
