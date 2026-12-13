import { expect, test } from "vitest"
import { navItems, getAvatarInitials } from "../../components/header.js"

test("navItems does not contain redundant Home link because logo navigates to home", () => {
  const hasHome = navItems.some(
    (item) => item.label.toLowerCase() === "home" || item.href === "/"
  )
  expect(
    hasHome,
    "Home navigation link must be removed from global navigation"
  ).toBe(false)
})

test("navItems does not contain redundant Search link because search bar exists in header", () => {
  const hasSearch = navItems.some(
    (item) => item.label.toLowerCase() === "search" || item.href === "/search"
  )
  expect(
    hasSearch,
    "Search navigation link must be removed from global navigation to prevent duplicate search controls"
  ).toBe(false)
})

test("navItems contains standard primary academic routes", () => {
  const labels = navItems.map((item) => item.label)
  expect(labels).toEqual(["Courses", "Course Materials", "Q&A"])

  const routes = navItems.map((item) => item.href)
  expect(routes).toEqual(["/courses", "/course-materials", "/questions"])
})

test("getAvatarInitials computes initials from student name, email, or fallback", () => {
  expect(getAvatarInitials({ name: "Segni Gutema" })).toBe("SG")
  expect(getAvatarInitials({ name: "Alice" })).toBe("A")
  expect(getAvatarInitials({ email: "student@university.edu" })).toBe("ST")
  expect(getAvatarInitials({ email: "johndoe@example.com" })).toBe("JO")
  expect(getAvatarInitials({})).toBe("ST")
  expect(getAvatarInitials(undefined)).toBe("ST")
})
