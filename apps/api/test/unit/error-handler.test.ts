import { describe, expect, it, vi } from "vitest"
import { HTTPException } from "hono/http-exception"
import { createApp } from "../../src/app.js"
import type {
  AuthProvider,
  AuthSession,
  AuthUser,
} from "../../src/middleware/auth.js"

function makeFakeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  const now = new Date()
  return {
    id: "user-1",
    name: "Ada",
    email: "ada@example.com",
    emailVerified: true,
    role: "student",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

function makeFakeSession(overrides: Partial<AuthSession> = {}): AuthSession {
  const now = new Date()
  return {
    id: "sess-1",
    userId: "user-1",
    token: "tok-1",
    expiresAt: new Date(now.getTime() + 60_000),
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

function buildTestApp() {
  const testApp = createApp()

  testApp.get("/api/__test-unexpected-error", () => {
    throw new Error("Sensitive internal database failure")
  })

  testApp.get("/api/__test-http-exception", () => {
    throw new HTTPException(418, { message: "Teapot" })
  })

  return testApp
}

describe("createApp", () => {
  it("returns structured JSON 500 for unexpected errors without leaking internals", async () => {
    const testApp = buildTestApp()
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    try {
      const res = await testApp.request("/api/__test-unexpected-error")
      expect(res.status).toBe(500)
      expect(res.headers.get("content-type") ?? "").toMatch(/application\/json/)
      expect(res.headers.get("cache-control")).toBe("private, no-store")

      const body = (await res.json()) as { error?: string }
      expect(body).toEqual({ error: "Internal server error" })
    } finally {
      errorSpy.mockRestore()
    }
  })

  it("preserves HTTPException status and returns structured JSON", async () => {
    const testApp = buildTestApp()
    const res = await testApp.request("/api/__test-http-exception")
    expect(res.status).toBe(418)
    expect(res.headers.get("content-type") ?? "").toMatch(/application\/json/)
    expect(res.headers.get("cache-control")).toBe("private, no-store")

    const body = (await res.json()) as { error?: string }
    expect(body).toEqual({ error: "Teapot" })
  })

  it("emits Cache-Control: private, no-store on /api/* responses including 404 and auth handler", async () => {
    const fakeAuth: AuthProvider = {
      handler: vi.fn(
        async () =>
          new Response(JSON.stringify({ session: null }), {
            status: 200,
            headers: { "content-type": "application/json" },
          })
      ),
      api: {
        getSession: vi.fn(async () => null),
      },
    }

    const testApp = createApp({ auth: fakeAuth })
    testApp.get("/api/__test-ok", (c) => c.json({ ok: true }))

    const okRes = await testApp.request("/api/__test-ok")
    expect(okRes.status).toBe(200)
    expect(okRes.headers.get("cache-control")).toBe("private, no-store")

    const notFoundRes = await testApp.request("/api/__test-missing-route")
    expect(notFoundRes.status).toBe(404)
    expect(notFoundRes.headers.get("cache-control")).toBe("private, no-store")

    const authRes = await testApp.request("/api/auth/get-session")
    expect(authRes.status).toBe(200)
    expect(authRes.headers.get("cache-control")).toBe("private, no-store")
    expect(fakeAuth.handler).toHaveBeenCalledTimes(1)

    const unauthRes = await testApp.request("/api/test-protected", {
      method: "POST",
    })
    expect(unauthRes.status).toBe(401)
    expect(unauthRes.headers.get("cache-control")).toBe("private, no-store")
    expect(fakeAuth.api.getSession).toHaveBeenCalledTimes(1)
  })

  it("routes injected auth dependency without mutating the default app", async () => {
    const mockUser = makeFakeUser()
    const mockAuth: AuthProvider = {
      handler: vi.fn(async () => new Response("custom-auth", { status: 200 })),
      api: {
        getSession: vi.fn(async () => ({
          user: mockUser,
          session: makeFakeSession({ userId: mockUser.id }),
        })),
      },
    }

    const injectedApp = createApp({
      auth: mockAuth,
    })

    const authRes = await injectedApp.request("/api/auth/ok")
    expect(await authRes.text()).toBe("custom-auth")

    const protectedRes = await injectedApp.request("/api/test-protected", {
      method: "POST",
    })
    expect(protectedRes.status).toBe(200)
    expect(await protectedRes.json()).toEqual({
      success: true,
      studentId: "user-1",
    })
  })
})
