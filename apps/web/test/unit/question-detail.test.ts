import { expect, test } from "vitest"
import {
  canAcceptAnswer,
  isAnswerAccepted,
  validateAnswerSubmission,
} from "../../app/questions/presentation.js"

test("canAcceptAnswer allows question author and rejects non-authors and guests", () => {
  // Author matches student
  expect(canAcceptAnswer("student_123", "student_123")).toBe(true)

  // Non-author student
  expect(canAcceptAnswer("student_123", "student_456")).toBe(false)

  // Unauthenticated guest
  expect(canAcceptAnswer("student_123", null)).toBe(false)
  expect(canAcceptAnswer("student_123", undefined)).toBe(false)
  expect(canAcceptAnswer(null, "student_123")).toBe(false)
})

test("isAnswerAccepted checks if answer matches acceptedAnswerId", () => {
  expect(isAnswerAccepted("ans_1", "ans_1")).toBe(true)
  expect(isAnswerAccepted("ans_1", "ans_2")).toBe(false)
  expect(isAnswerAccepted(null, "ans_1")).toBe(false)
  expect(isAnswerAccepted(undefined, "ans_1")).toBe(false)
})

test("validateAnswerSubmission enforces non-empty trimmed body", () => {
  const emptyRes = validateAnswerSubmission("   ")
  expect(emptyRes.valid).toBe(false)
  expect(emptyRes.error ?? "").toMatch(/empty/i)

  const validRes = validateAnswerSubmission("Here is **step 1** of recursion.")
  expect(validRes.valid).toBe(true)
  expect(validRes.body).toBe("Here is **step 1** of recursion.")
})
