import { z } from "zod"
import { MAX_PAGE_SIZE } from "../types/search"

/**
 * Shared helper for optional trimmed query string parameters.
 * Empty or whitespace-only strings normalize to `undefined`.
 */
export const optionalQueryString = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : undefined))

/**
 * Shared helper for optional boolean query parameters (e.g. `?unanswered=true`).
 */
export const optionalBooleanQueryParam = z
  .string()
  .trim()
  .toLowerCase()
  .optional()
  .transform((val) => {
    if (val === "true" || val === "1") return true
    if (val === "false" || val === "0") return false
    return undefined
  })

/**
 * Shared helper for bounded keyset `limit` query parameters.
 * Blank strings fall back to `defaultLimit`; non-integer or out-of-range values fail.
 */
export function optionalLimitQueryParam(defaultLimit: number) {
  return z.preprocess(
    (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
    z.coerce
      .number()
      .int("Limit must be an integer")
      .min(1, "Limit must be at least 1")
      .max(MAX_PAGE_SIZE, `Limit cannot exceed ${MAX_PAGE_SIZE}`)
      .default(defaultLimit)
  )
}
