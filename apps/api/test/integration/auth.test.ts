import { createSign, generateKeyPairSync } from "node:crypto"
import { describe, expect, it, onTestFinished, vi } from "vitest"
import { app } from "../../src/app.js"
import {
  cleanupStudentByEmail,
  createAuthenticatedStudent,
  createTestScope,
} from "./fixtures.js"

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")
}

function createSignedGoogleIdToken(params: {
  privateKey: ReturnType<typeof generateKeyPairSync>["privateKey"]
  kid: string
  audience: string
  sub: string
  email: string
  name: string
  nonce?: string
}): string {
  const now = Math.floor(Date.now() / 1000)
  const header = toBase64Url(
    JSON.stringify({ alg: "RS256", typ: "JWT", kid: params.kid })
  )
  const payload = toBase64Url(
    JSON.stringify({
      iss: "https://accounts.google.com",
      aud: params.audience,
      sub: params.sub,
      email: params.email,
      email_verified: true,
      name: params.name,
      picture: "https://example.com/avatar.png",
      iat: now,
      exp: now + 3600,
      ...(params.nonce ? { nonce: params.nonce } : {}),
    })
  )
  const signingInput = `${header}.${payload}`
  const signer = createSign("RSA-SHA256")
  signer.update(signingInput)
  signer.end()
  const signature = toBase64Url(signer.sign(params.privateKey))
  return `${signingInput}.${signature}`
}

describe("Auth API integration", () => {
  it("POST /api/auth/sign-up/email registers student and returns session cookie", async () => {
    const scope = createTestScope("auth_signup")
    const email = scope.email("student")
    onTestFinished(() => cleanupStudentByEmail(email))

    const res = await app.request("/api/auth/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name: "Alex Doe",
        email,
        password: "SecurePassword123!",
      }),
    })

    expect(res.status).toBe(200)
    const setCookie = res.headers.get("set-cookie")
    expect(setCookie).toBeTruthy()
    expect(setCookie).toMatch(/better-auth\.session_token/)
  })

  it("POST /api/auth/sign-up/email rejects duplicate email registration", async () => {
    const scope = createTestScope("auth_dup")
    const student = await createAuthenticatedStudent({ scope, label: "dup" })

    const dupRes = await app.request("/api/auth/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name: "Duplicate Student",
        email: student.email,
        password: "AnotherPassword123!",
      }),
    })

    expect(dupRes.status).toBeGreaterThanOrEqual(400)
    expect(dupRes.status).toBeLessThan(500)
    const body = (await dupRes.json()) as {
      code?: string
      message?: string
      error?: string
    }
    expect(body.code ?? body.message ?? body.error).toBeTruthy()
  })

  it("Student authentication lifecycle: sign-in, session query, and sign-out", async () => {
    const scope = createTestScope("auth_lifecycle")
    const email = scope.email("lifecycle")
    const password = "LifecyclePassword123!"
    onTestFinished(() => cleanupStudentByEmail(email))

    // 1. Sign up first
    const signUpRes = await app.request("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Lifecycle Student", email, password }),
    })
    expect(signUpRes.status).toBe(200)

    // 2. Sign in with credentials
    const signInRes = await app.request("/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    })
    expect(signInRes.status).toBe(200)
    const sessionCookie = signInRes.headers.get("set-cookie")
    expect(sessionCookie).toBeTruthy()

    const cookieHeader = sessionCookie!.split(";")[0]!
    expect(cookieHeader).toBeTruthy()

    // 3. Get session with cookie
    const sessionRes = await app.request("/api/auth/get-session", {
      method: "GET",
      headers: {
        cookie: cookieHeader,
      },
    })
    expect(sessionRes.status).toBe(200)
    const sessionBody = (await sessionRes.json()) as {
      user?: { email: string }
    }
    expect(sessionBody?.user?.email).toBe(email)

    // 4. Sign out (origin must be a trusted browser-facing origin)
    const signOutRes = await app.request("/api/auth/sign-out", {
      method: "POST",
      headers: {
        cookie: cookieHeader,
        origin: "http://localhost:3000",
      },
    })
    expect(signOutRes.status).toBe(200)

    // 5. Subsequent session query should return null / no user
    const sessionAfterSignOut = await app.request("/api/auth/get-session", {
      method: "GET",
      headers: {
        cookie: cookieHeader,
      },
    })
    const afterBody = (await sessionAfterSignOut.json()) as {
      user?: { id: string }
    } | null
    expect(afterBody).toBeNull()
  })

  it("requireAuth middleware blocks unauthenticated requests and permits authenticated requests", async () => {
    const scope = createTestScope("auth_guard")

    // 1. Unauthenticated request to protected mutation should be 401
    const unauthRes = await app.request("/api/test-protected", {
      method: "POST",
    })
    expect(unauthRes.status).toBe(401)
    const unauthBody = (await unauthRes.json()) as { error?: string }
    expect(unauthBody.error).toBe("Unauthorized")

    // 2. Authenticated request with session cookie should be 200
    const student = await createAuthenticatedStudent({
      scope,
      label: "guarded",
      name: "Guarded Student",
    })

    const authRes = await app.request("/api/test-protected", {
      method: "POST",
      headers: {
        cookie: student.cookie,
      },
    })
    expect(authRes.status).toBe(200)
    const authBody = (await authRes.json()) as {
      success?: boolean
      studentId?: string
    }
    expect(authBody.success).toBe(true)
    expect(authBody.studentId).toBe(student.userId)
  })

  it("optionalAuth middleware provides student context when present and allows anonymous when absent", async () => {
    const scope = createTestScope("auth_optional")

    // 1. Anonymous request to public read route
    const anonRes = await app.request("/api/test-public", {
      method: "GET",
    })
    expect(anonRes.status).toBe(200)
    const anonBody = (await anonRes.json()) as {
      authenticated?: boolean
      student?: { email?: string } | null
    }
    expect(anonBody.authenticated).toBe(false)
    expect(anonBody.student).toBeNull()

    // 2. Authenticated request to public read route
    const student = await createAuthenticatedStudent({
      scope,
      label: "public_reader",
      name: "Reader Student",
    })

    const authRes = await app.request("/api/test-public", {
      method: "GET",
      headers: {
        cookie: student.cookie,
      },
    })
    expect(authRes.status).toBe(200)
    const authBody = (await authRes.json()) as {
      authenticated?: boolean
      student?: { email?: string } | null
    }
    expect(authBody.authenticated).toBe(true)
    expect(authBody.student?.email).toBe(student.email)
  })

  it("POST /api/votes returns 404 because Vote is removed in v2", async () => {
    const res = await app.request("/api/votes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        targetType: "question",
        targetId: "any-id",
        value: 1,
      }),
    })
    expect(res.status).toBe(404)
  })

  it("public Q&A and Search reads perform zero session lookups", async () => {
    const { auth } = await import("../../src/lib/auth.js")
    const spy = vi.spyOn(auth.api, "getSession")
    onTestFinished(() => spy.mockRestore())

    const headers = { cookie: "better-auth.session_token=fake-token" }
    const qListRes = await app.request("/api/questions", { headers })
    expect(qListRes.status).toBe(200)

    const qDetailRes = await app.request("/api/questions/missing-id", {
      headers,
    })
    expect(qDetailRes.status).toBe(404)

    const searchRes = await app.request("/api/search?q=test", { headers })
    expect(searchRes.status).toBe(200)

    expect(spy).not.toHaveBeenCalled()
  })

  it("POST /api/auth/sign-in/social initiates Google OAuth flow with redirect url", async () => {
    const res = await app.request("/api/auth/sign-in/social", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:8787",
      },
      body: JSON.stringify({
        provider: "google",
        callbackURL: "http://localhost:3000/",
      }),
    })

    expect(res.status).toBe(200)
    const body = (await res.json()) as { url?: string }
    expect(body.url).toBeTruthy()
    expect(body.url).toMatch(/accounts\.google\.com|google/)
  })

  it("GET /api/auth/callback/google completes OAuth flow with mocked provider responses", async () => {
    const scope = createTestScope("auth_google_cb")
    const email = scope.email("google")
    const googleSub = scope.id("google_sub")
    onTestFinished(() => cleanupStudentByEmail(email))

    const initRes = await app.request("/api/auth/sign-in/social", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        provider: "google",
        callbackURL: "http://localhost:3000/",
      }),
    })
    expect(initRes.status).toBe(200)

    const initBody = (await initRes.json()) as { url?: string }
    expect(initBody.url).toBeTruthy()
    const oauthUrl = new URL(initBody.url!)
    const state = oauthUrl.searchParams.get("state")
    expect(state).toBeTruthy()

    const stateCookie = initRes.headers.get("set-cookie")?.split(";")[0]
    const nonce = oauthUrl.searchParams.get("nonce") ?? undefined
    const kid = `mock-google-kid-${scope.suffix}`
    const { publicKey, privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
    })
    const publicJwk = publicKey.export({ format: "jwk" })
    const idToken = createSignedGoogleIdToken({
      privateKey,
      kid,
      audience: process.env.GOOGLE_CLIENT_ID ?? "test-google-client-id",
      sub: googleSub,
      email,
      name: "Google Mock Student",
      nonce,
    })

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const targetUrl =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url

      if (targetUrl.includes("oauth2.googleapis.com/token")) {
        return new Response(
          JSON.stringify({
            access_token: "mock-google-access-token",
            id_token: idToken,
            token_type: "Bearer",
            expires_in: 3600,
            scope: "openid email profile",
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          }
        )
      }

      if (targetUrl.includes("googleapis.com/oauth2/v3/certs")) {
        return new Response(
          JSON.stringify({
            keys: [
              {
                ...publicJwk,
                kid,
                alg: "RS256",
                use: "sig",
              },
            ],
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          }
        )
      }

      throw new Error(
        `Unexpected external fetch during OAuth test: ${targetUrl}`
      )
    })

    vi.stubGlobal("fetch", fetchMock)
    onTestFinished(() => {
      vi.unstubAllGlobals()
    })

    const callbackRes = await app.request(
      `/api/auth/callback/google?code=mock-auth-code&state=${encodeURIComponent(state!)}`,
      {
        method: "GET",
        headers: stateCookie ? { cookie: stateCookie } : undefined,
        redirect: "manual",
      }
    )

    expect([200, 302]).toContain(callbackRes.status)
    expect(fetchMock).toHaveBeenCalled()

    const setCookieHeader = callbackRes.headers.get("set-cookie")
    expect(setCookieHeader).toBeTruthy()
    const sessionTokenMatch = setCookieHeader!.match(
      /better-auth\.session_token=[^;]+/
    )
    expect(sessionTokenMatch).toBeTruthy()

    const sessionRes = await app.request("/api/auth/get-session", {
      method: "GET",
      headers: {
        cookie: sessionTokenMatch![0],
      },
    })
    expect(sessionRes.status).toBe(200)
    const sessionBody = (await sessionRes.json()) as {
      user?: { email?: string; name?: string }
    }
    expect(sessionBody?.user?.email).toBe(email)
    expect(sessionBody?.user?.name).toBe("Google Mock Student")
  })

  it("Auth endpoints accept requests from frontend origin http://localhost:3001", async () => {
    const scope = createTestScope("auth_3001")
    const email = scope.email("port3001")
    const password = "Port3001Password123!"
    onTestFinished(() => cleanupStudentByEmail(email))

    // 1. Sign up with origin: http://localhost:3001
    const signUpRes = await app.request("/api/auth/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3001",
      },
      body: JSON.stringify({ name: "Port 3001 Student", email, password }),
    })
    expect(signUpRes.status).toBe(200)
    const sessionCookie = signUpRes.headers.get("set-cookie")
    expect(sessionCookie).toBeTruthy()
    const cookieHeader = sessionCookie!.split(";")[0]!

    // 2. Sign in with origin: http://localhost:3001
    const signInRes = await app.request("/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3001",
      },
      body: JSON.stringify({ email, password }),
    })
    expect(signInRes.status).toBe(200)

    // 3. Sign out with origin: http://localhost:3001
    const signOutRes = await app.request("/api/auth/sign-out", {
      method: "POST",
      headers: {
        cookie: cookieHeader,
        origin: "http://localhost:3001",
      },
    })
    expect(signOutRes.status).toBe(200)

    // 4. Social sign in with origin and callback on http://localhost:3001
    const socialRes = await app.request("/api/auth/sign-in/social", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3001",
      },
      body: JSON.stringify({
        provider: "google",
        callbackURL: "http://localhost:3001/",
      }),
    })
    expect(socialRes.status).toBe(200)
  })
})
