import { cookies } from "next/headers"
import { createServerClient, type Client } from "@gibiverse/api-client"

export type JsonReadableResponse = {
  ok: boolean
  json(): Promise<unknown>
}

/**
 * Create a server-side API client that forwards incoming request cookies
 * so authenticated SSR requests carry the Student's session identity.
 */
export async function getServerClient(): Promise<Client> {
  let cookieHeader: string | undefined
  try {
    const cookieStore = await cookies()
    cookieHeader = cookieStore.toString() || undefined
  } catch {
    // Outside a Next.js request scope (e.g., unit tests); proceed without cookies.
  }
  return createServerClient(cookieHeader)
}

/**
 * Parses an optional SSR JSON array response, falling back to `[]` when the
 * supporting endpoint fails or returns an unexpected payload.
 */
export async function readJsonArrayOrEmpty<T>(
  res: JsonReadableResponse | null | undefined
): Promise<T[]> {
  if (!res?.ok) return []
  try {
    const data = await res.json()
    return Array.isArray(data) ? (data as T[]) : []
  } catch {
    return []
  }
}

/**
 * Parses a primary SSR JSON array response and signals whether the fetch or
 * payload decoding failed so pages can render an error state instead of `[]`.
 */
export async function readJsonArrayStrict<T>(
  res: JsonReadableResponse | null | undefined
): Promise<{ data: T[]; failed: boolean }> {
  if (!res?.ok) return { data: [], failed: true }
  try {
    const data = await res.json()
    return Array.isArray(data)
      ? { data: data as T[], failed: false }
      : { data: [], failed: true }
  } catch {
    return { data: [], failed: true }
  }
}

/**
 * Parses a primary SSR JSON object response and signals whether the fetch or
 * payload decoding failed.
 */
export async function readJsonObjectStrict<T extends Record<string, unknown>>(
  res: JsonReadableResponse | null | undefined
): Promise<{ data: T | null; failed: boolean }> {
  if (!res?.ok) return { data: null, failed: true }
  try {
    const data = await res.json()
    return data && typeof data === "object" && !Array.isArray(data)
      ? { data: data as T, failed: false }
      : { data: null, failed: true }
  } catch {
    return { data: null, failed: true }
  }
}
