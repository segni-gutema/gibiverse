import { cookies } from "next/headers"
import { createServerClient, type Client } from "@gibiverse/api-client"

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
