import { z } from "zod"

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
