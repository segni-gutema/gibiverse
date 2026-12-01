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
