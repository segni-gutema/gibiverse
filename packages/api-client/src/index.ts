import { hcWithType, type Client } from "@gibiverse/api/hc"

/** Prefer same-origin in the browser so Next rewrites preserve session cookies. */
function resolveBaseUrl(baseUrl?: string) {
  if (baseUrl) return baseUrl
  if (typeof globalThis !== "undefined" && "location" in globalThis) {
    const location = (globalThis as { location?: { origin?: string } }).location
    if (location?.origin) return location.origin
  }
  return process.env.API_URL || "http://localhost:8787"
}

export function createClient(baseUrl?: string): Client {
  return hcWithType(resolveBaseUrl(baseUrl))
}

export function createServerClient(
  cookieHeader?: string | null,
  baseUrl?: string
): Client {
  return hcWithType(resolveBaseUrl(baseUrl), {
    headers: cookieHeader ? { cookie: cookieHeader } : undefined,
  })
}

export const client: Client = createClient()

export function courseMaterialPreviewUrl(id: string): string {
  return `/api/course-materials/${id}/preview-url`
}

export function courseMaterialDownloadUrl(id: string): string {
  return `/api/course-materials/${id}/download`
}

export type { Client }
export type { InferResponseType, InferRequestType } from "hono/client"
