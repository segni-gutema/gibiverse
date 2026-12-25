import { createSign, generateKeyPairSync } from "node:crypto"
import { eq } from "drizzle-orm"
import { describe, expect, it, onTestFinished, vi } from "vitest"
import { app, createApp } from "../../src/app.js"
import db from "../../src/db/index.js"
import { user as userTable } from "../../src/db/schema/auth.js"
import { SinkEmailProvider } from "../../src/email/index.js"
import {
  cleanupStudentByEmail,
  createAuthenticatedStudent,
  createTestScope,
} from "./fixtures.js"

function extractVerificationUrl(text: string): string {
  const match = text.match(/https?:\/\/\S+verify-email\S*/)
  expect(
    match?.[0],
    `Expected verification URL in email text: ${text}`
  ).toBeTruthy()
  return match![0]
}

function extractResetPasswordUrl(text: string): string {
  const match = text.match(/https?:\/\/\S+reset-password\/\S*/)
  expect(
    match?.[0],
    `Expected reset password URL in email text: ${text}`
  ).toBeTruthy()
  return match![0]
}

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
  it("POST /api/auth/sign-up/email creates unverified user, withholds session, and sends verification email", async () => {
    const scope = createTestScope("auth_signup")
    const email = scope.email("student")
    onTestFinished(() => cleanupStudentByEmail(email))

    const sink = new SinkEmailProvider()
    const testApp = createApp({ email: sink })

    const res = await testApp.request("/api/auth/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        name: "Alex Doe",
        email,
        password: "SecurePassword123!",
        callbackURL: "/courses",
      }),
    })

    expect(res.status).toBe(200)
    const setCookie = res.headers.get("set-cookie")
    expect(setCookie).toBeFalsy()

    const body = (await res.json()) as {
      token?: string | null
      user?: { id: string; email: string; emailVerified: boolean }
    }
    expect(body.token).toBeNull()
    expect(body.user?.email).toBe(email)
    expect(body.user?.emailVerified).toBe(false)

    await vi.waitFor(() => {
      expect(sink.getMessages()).toHaveLength(1)
    })

    // Inspect via /api/test-emails
    const listRes = await testApp.request(
      `/api/test-emails?to=${encodeURIComponent(email)}`
    )
    expect(listRes.status).toBe(200)
    const listBody = (await listRes.json()) as {
      emails: Array<{ to: string; subject: string; text: string }>
    }
    expect(listBody.emails).toHaveLength(1)
    expect(listBody.emails[0]?.subject).toMatch(/verify/i)

    // Unverified sign-in is rejected with 403 EMAIL_NOT_VERIFIED and resends
    const blockedRes = await testApp.request("/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        email,
        password: "SecurePassword123!",
      }),
    })
    expect(blockedRes.status).toBe(403)
    const blockedBody = (await blockedRes.json()) as { code?: string }
    expect(blockedBody.code).toBe("EMAIL_NOT_VERIFIED")

    await vi.waitFor(() => {
      expect(sink.getMessages()).toHaveLength(2)
    })

    // Clicking verification link verifies the email and auto-signs in
    const verifyUrl = extractVerificationUrl(listBody.emails[0]!.text)
    const parsedVerifyUrl = new URL(verifyUrl)
    const verifyRes = await testApp.request(
      `${parsedVerifyUrl.pathname}${parsedVerifyUrl.search}`,
      {
        method: "GET",
        redirect: "manual",
      }
    )
    expect(verifyRes.status).toBe(302)
    expect(verifyRes.headers.get("location")).toContain("/courses")
    const verifyCookie = verifyRes.headers.get("set-cookie")
    expect(verifyCookie).toMatch(/better-auth\.session_token/)

    const cookieHeader = verifyCookie!.split(";")[0]!
    const sessionRes = await testApp.request("/api/auth/get-session", {
      headers: { cookie: cookieHeader },
    })
    expect(sessionRes.status).toBe(200)
    const sessionBody = (await sessionRes.json()) as {
      user?: { email: string; emailVerified: boolean }
    }
    expect(sessionBody.user?.email).toBe(email)
    expect(sessionBody.user?.emailVerified).toBe(true)

    // DELETE /api/test-emails clears the sink
    const clearRes = await testApp.request("/api/test-emails", {
      method: "DELETE",
    })
    expect(clearRes.status).toBe(204)
    expect(sink.getMessages()).toHaveLength(0)
  })

  it("POST /api/auth/sign-up/email returns generic anti-enumeration response for duplicate email", async () => {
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

    expect(dupRes.status).toBe(200)
    expect(dupRes.headers.get("set-cookie")).toBeFalsy()
    const body = (await dupRes.json()) as {
      token?: string | null
      user?: { id?: string; email?: string; emailVerified?: boolean }
    }
    expect(body.token).toBeNull()
    expect(body.user?.email).toBe(student.email.toLowerCase())
    expect(body.user?.emailVerified).toBe(false)

    // Existing account must remain untouched and verified
    const [existing] = await db
      .select()
      .from(userTable)
      .where(eq(userTable.id, student.userId))
    expect(existing?.name).toBe(student.name)
    expect(existing?.emailVerified).toBe(true)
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

    // Verify email before signing in
    await db
      .update(userTable)
      .set({ emailVerified: true })
      .where(eq(userTable.email, email))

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

    // Mark verified before sign-in
    await db
      .update(userTable)
      .set({ emailVerified: true })
      .where(eq(userTable.email, email))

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
    const sessionCookie = signInRes.headers.get("set-cookie")
    expect(sessionCookie).toBeTruthy()
    const cookieHeader = sessionCookie!.split(";")[0]!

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

  it("two-step password reset sends reset email, sets new password, and revokes existing sessions", async () => {
    const scope = createTestScope("auth_reset")
    const oldPassword = "OldPassword123!"
    const student = await createAuthenticatedStudent({
      scope,
      label: "reset",
      password: oldPassword,
    })
    const newPassword = "NewSecurePassword456!"

    const sink = new SinkEmailProvider()
    const testApp = createApp({ email: sink })

    // Verify existing session is currently active
    const beforeSessionRes = await testApp.request("/api/auth/get-session", {
      headers: { cookie: student.cookie },
    })
    expect(beforeSessionRes.status).toBe(200)
    const beforeSession = (await beforeSessionRes.json()) as {
      user?: { id: string }
    } | null
    expect(beforeSession?.user?.id).toBe(student.userId)

    // 1. Request password reset
    const requestRes = await testApp.request(
      "/api/auth/request-password-reset",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          email: student.email,
          redirectTo: "/reset-password",
        }),
      }
    )
    expect(requestRes.status).toBe(200)

    await vi.waitFor(() => {
      expect(sink.getMessages()).toHaveLength(1)
    })

    const listRes = await testApp.request(
      `/api/test-emails?to=${encodeURIComponent(student.email)}`
    )
    expect(listRes.status).toBe(200)
    const listBody = (await listRes.json()) as {
      emails: Array<{ subject: string; text: string }>
    }
    expect(listBody.emails).toHaveLength(1)
    expect(listBody.emails[0]?.subject).toMatch(/reset/i)

    // 2. Follow token verification callback link
    const resetCallbackUrl = extractResetPasswordUrl(listBody.emails[0]!.text)
    const parsedCallback = new URL(resetCallbackUrl)
    const callbackRes = await testApp.request(
      `${parsedCallback.pathname}${parsedCallback.search}`,
      {
        method: "GET",
        redirect: "manual",
      }
    )
    expect(callbackRes.status).toBe(302)
    const location = callbackRes.headers.get("location")
    expect(location).toBeTruthy()
    const redirectUrl = new URL(location!, "http://localhost:3000")
    expect(redirectUrl.pathname).toBe("/reset-password")
    const token = redirectUrl.searchParams.get("token")
    expect(token).toBeTruthy()

    // 3. Complete reset with new password
    const resetRes = await testApp.request("/api/auth/reset-password", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        newPassword,
        token,
      }),
    })
    expect(resetRes.status).toBe(200)

    // 4. Existing session must be revoked
    const afterSessionRes = await testApp.request("/api/auth/get-session", {
      headers: { cookie: student.cookie },
    })
    const afterSession = (await afterSessionRes.json()) as {
      user?: { id: string }
    } | null
    expect(afterSession).toBeNull()

    // 5. Old password fails, new password succeeds
    const oldSignInRes = await testApp.request("/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        email: student.email,
        password: oldPassword,
      }),
    })
    expect(oldSignInRes.status).toBe(401)

    const newSignInRes = await testApp.request("/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        email: student.email,
        password: newPassword,
      }),
    })
    expect(newSignInRes.status).toBe(200)

    // 6. Reusing the same token fails with 400
    const reuseRes = await testApp.request("/api/auth/reset-password", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        newPassword: "AnotherPassword789!",
        token,
      }),
    })
    expect(reuseRes.status).toBe(400)
  })

  it("password reset returns generic 200 for unknown email without sending mail and redirects invalid tokens to error=INVALID_TOKEN", async () => {
    const sink = new SinkEmailProvider()
    const testApp = createApp({ email: sink })

    const unknownRes = await testApp.request(
      "/api/auth/request-password-reset",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          email: "nobody-here@university.edu",
          redirectTo: "/reset-password",
        }),
      }
    )
    expect(unknownRes.status).toBe(200)
    expect(sink.getMessages()).toHaveLength(0)

    const badCallbackRes = await testApp.request(
      "/api/auth/reset-password/not-a-real-token?callbackURL=%2Freset-password",
      {
        method: "GET",
        redirect: "manual",
      }
    )
    expect(badCallbackRes.status).toBe(302)
    const location = badCallbackRes.headers.get("location")
    expect(location).toBeTruthy()
    const redirectUrl = new URL(location!, "http://localhost:3000")
    expect(redirectUrl.pathname).toBe("/reset-password")
    expect(redirectUrl.searchParams.get("error")).toBe("INVALID_TOKEN")
  })
})
