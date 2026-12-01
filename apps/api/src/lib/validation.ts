import type { Context } from "hono"

/**
 * Shared `@hono/zod-validator` error hook returning consistent 400 `{ error }` responses.
 */
export function validationErrorHandler(fallback = "Invalid request") {
  return (
    result:
      | { success: true; data: unknown }
      | { success: false; error: { issues: Array<{ message: string }> } },
    c: Context
  ) => {
    if (!result.success) {
      return c.json({ error: result.error.issues[0]?.message ?? fallback }, 400)
    }
  }
}
