import type { MiddlewareHandler } from "hono"
import { auth as defaultAuth } from "../lib/auth.js"

export type AuthUser = typeof defaultAuth.$Infer.Session.user
export type AuthSession = typeof defaultAuth.$Infer.Session.session

export type AuthProvider = {
  handler: (request: Request) => Promise<Response>
  api: {
    getSession: (input: {
      headers: Headers
    }) => Promise<{ user: AuthUser; session: AuthSession } | null>
  }
}

declare module "hono" {
  interface ContextVariableMap {
    auth?: AuthProvider
    user: AuthUser | null
    session: AuthSession | null
  }
}

export const requireAuth: MiddlewareHandler = async (c, next) => {
  const activeAuth = c.get("auth") ?? defaultAuth
  const session = await activeAuth.api.getSession({
    headers: c.req.raw.headers,
  })

  if (!session) {
    return c.json({ error: "Unauthorized" }, 401)
  }

  c.set("user", session.user)
  c.set("session", session.session)
  return next()
}

export const optionalAuth: MiddlewareHandler = async (c, next) => {
  const activeAuth = c.get("auth") ?? defaultAuth
  const session = await activeAuth.api.getSession({
    headers: c.req.raw.headers,
  })

  if (session) {
    c.set("user", session.user)
    c.set("session", session.session)
  } else {
    c.set("user", null)
    c.set("session", null)
  }

  return next()
}
