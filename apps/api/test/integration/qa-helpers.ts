import { eq } from "drizzle-orm"
import { onTestFinished } from "vitest"
import db from "../../src/db/index.js"
import { answer, question } from "../../src/db/schema/question.js"
import type { TestScope } from "./fixtures.js"

export type SeededAnswer = {
  id: string
  body: string
  questionId: string
  userId: string
}

export async function seedAnswer(options: {
  scope: TestScope
  questionId: string
  userId: string
  label?: string
  body?: string
  createdAt?: Date
}): Promise<SeededAnswer> {
  const label = options.label ?? "ans"
  const id = options.scope.id(label)
  const body = options.body ?? `Test answer body ${id}`

  await db.insert(answer).values({
    id,
    body,
    questionId: options.questionId,
    userId: options.userId,
    ...(options.createdAt ? { createdAt: options.createdAt } : {}),
  })
  onTestFinished(async () => {
    await db.delete(answer).where(eq(answer.id, id))
  })

  return {
    id,
    body,
    questionId: options.questionId,
    userId: options.userId,
  }
}

export function registerQuestionCleanup(questionId: string): void {
  onTestFinished(async () => {
    await db.delete(question).where(eq(question.id, questionId))
  })
}
