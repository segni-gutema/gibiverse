import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import { describe, expect, it, onTestFinished } from "vitest"
import { createApp } from "../../src/app.js"
import db from "../../src/db/index.js"
import {
  account as accountTable,
  session as sessionTable,
  user as userTable,
  verification as verificationTable,
} from "../../src/db/schema/auth.js"
import { courseMaterial } from "../../src/db/schema/course-material.js"
import { answer, question } from "../../src/db/schema/question.js"
import { SinkEmailProvider } from "../../src/email/index.js"
import { DELETED_USER_NAME } from "@gibiverse/shared/types"
import {
  cleanupStudentByEmail,
  createAuthenticatedStudent,
  createTestScope,
  seedAcademicHierarchy,
} from "./fixtures.js"

function extractDeleteAccountUrl(text: string): string {
  const match = text.match(/https?:\/\/\S+delete-user\/callback\S*/)
  expect(
    match?.[0],
    `Expected delete-account callback URL in email text: ${text}`
  ).toBeTruthy()
  return match![0]
}

async function seedGoogleOnlyUser(params: {
  email: string
  name: string
}): Promise<{ userId: string; cookie: string }> {
  const userId = `u_${randomUUID()}`
  const token = `tok_${randomUUID()}`
  const sink = new SinkEmailProvider()
  const testApp = createApp({ email: sink })

  await db.insert(userTable).values({
    id: userId,
    name: params.name,
    email: params.email,
    emailVerified: true,
    role: "student",
  })

  await db.insert(accountTable).values({
    id: `acc_${randomUUID()}`,
    accountId: `google_sub_${randomUUID()}`,
    providerId: "google",
    userId,
    password: null,
  })

  await db.insert(sessionTable).values({
    id: `sess_${randomUUID()}`,
    userId,
    token,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  })

  // Obtain a properly signed Better Auth cookie via sign-in? Better Auth signs
  // session cookies with HMAC, so generate one via Better Auth's signCookie
  // helper or create the user + verify via test-app auth handler.
  // Use a real Better Auth signed cookie by creating an authenticated session
  // first, then removing the credential account row.
  await db.delete(sessionTable).where(eq(sessionTable.token, token))
  await db.delete(accountTable).where(eq(accountTable.userId, userId))
  await db.delete(userTable).where(eq(userTable.id, userId))

  const signupRes = await testApp.request("/api/auth/sign-up/email", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://localhost:3000",
    },
    body: JSON.stringify({
      name: params.name,
      email: params.email,
      password: "TempPassword123!",
    }),
  })
  expect(signupRes.status).toBe(200)
  const signupData = (await signupRes.json()) as { user: { id: string } }
  const createdUserId = signupData.user.id

  await db
    .update(userTable)
    .set({ emailVerified: true })
    .where(eq(userTable.id, createdUserId))

  const signInRes = await testApp.request("/api/auth/sign-in/email", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://localhost:3000",
    },
    body: JSON.stringify({
      email: params.email,
      password: "TempPassword123!",
    }),
  })
  expect(signInRes.status).toBe(200)
  const cookie = signInRes.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ")

  // Convert to passwordless Google-only account
  await db.delete(accountTable).where(eq(accountTable.userId, createdUserId))
  await db.insert(accountTable).values({
    id: `acc_google_${randomUUID()}`,
    accountId: `google_sub_${randomUUID()}`,
    providerId: "google",
    userId: createdUserId,
    password: null,
  })

  return { userId: createdUserId, cookie }
}

describe("Account API & anonymize-on-delete integration", () => {
  it("POST /api/account/set-password rejects unauthenticated callers with 401", async () => {
    const testApp = createApp({ email: new SinkEmailProvider() })
    const res = await testApp.request("/api/account/set-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ newPassword: "NewPassword123!" }),
    })
    expect(res.status).toBe(401)
  })

  it("sets a password for a passwordless Google-only User and returns 409 when called again", async () => {
    const scope = createTestScope("acct_setpw")
    const email = scope.email("google")
    onTestFinished(() => cleanupStudentByEmail(email))

    const sink = new SinkEmailProvider()
    const testApp = createApp({ email: sink })
    const googleUser = await seedGoogleOnlyUser({
      email,
      name: "Google Student",
    })

    // First call succeeds
    const setRes = await testApp.request("/api/account/set-password", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: googleUser.cookie,
      },
      body: JSON.stringify({ newPassword: "BrandNewPassword123!" }),
    })
    expect(setRes.status).toBe(200)
    expect(await setRes.json()).toEqual({ status: true })

    // Verify default user.role === "student"
    const [dbUser] = await db
      .select({ role: userTable.role })
      .from(userTable)
      .where(eq(userTable.id, googleUser.userId))
    expect(dbUser?.role).toBe("student")

    // Calling set-password again returns 409 Conflict
    const secondRes = await testApp.request("/api/account/set-password", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: googleUser.cookie,
      },
      body: JSON.stringify({ newPassword: "AnotherPassword123!" }),
    })
    expect(secondRes.status).toBe(409)

    // Can now sign in with the newly set password
    const signInRes = await testApp.request("/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        email,
        password: "BrandNewPassword123!",
      }),
    })
    expect(signInRes.status).toBe(200)
  }, 15_000)

  it("credential account deletion removes auth rows, preserves contributions + Accepted Answer as Deleted User, and blocks mutations with 403", async () => {
    const scope = createTestScope("acct_delete_cred")
    const hierarchy = await seedAcademicHierarchy({ scope })
    const authorPassword = "AuthorPassword123!"
    const author = await createAuthenticatedStudent({
      scope,
      label: "author",
      name: "Doomed Author",
      password: authorPassword,
    })
    const other = await createAuthenticatedStudent({
      scope,
      label: "other",
      name: "Other Student",
    })

    const materialId = scope.id("mat")
    const questionId = scope.id("q")
    const answerId = scope.id("a")

    await db.insert(courseMaterial).values({
      id: materialId,
      title: `Surviving Material ${scope.suffix}`,
      courseId: hierarchy.courseId,
      userId: author.userId,
      courseMaterialType: "notes",
      academicPeriod: "2026/2027 semester 1",
      filePath: `course-materials/${materialId}/notes.pdf`,
      fileName: "notes.pdf",
      mimeType: "application/pdf",
      fileSize: 1024,
    })
    await db.insert(question).values({
      id: questionId,
      title: `Surviving Question ${scope.suffix}`,
      body: "Does this survive account deletion?",
      courseId: hierarchy.courseId,
      userId: author.userId,
      answerCount: 1,
    })
    await db.insert(answer).values({
      id: answerId,
      body: "Yes, preserved as Deleted User.",
      questionId,
      userId: author.userId,
    })
    await db
      .update(question)
      .set({ acceptedAnswerId: answerId })
      .where(eq(question.id, questionId))

    // Seed a leftover verification row for this user
    await db.insert(verificationTable).values({
      id: `ver_${randomUUID()}`,
      identifier: author.email,
      value: author.userId,
      expiresAt: new Date(Date.now() + 60_000),
    })

    onTestFinished(async () => {
      await db.delete(answer).where(eq(answer.id, answerId))
      await db.delete(question).where(eq(question.id, questionId))
      await db.delete(courseMaterial).where(eq(courseMaterial.id, materialId))
    })

    const testApp = createApp({ email: new SinkEmailProvider() })

    // Wrong password rejected without deleting
    const badRes = await testApp.request("/api/auth/delete-user", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        cookie: author.cookie,
      },
      body: JSON.stringify({ password: "WrongPassword999!" }),
    })
    expect(badRes.status).toBe(400)

    const [stillExists] = await db
      .select({ id: userTable.id })
      .from(userTable)
      .where(eq(userTable.id, author.userId))
    expect(stillExists).toBeTruthy()

    // Correct password deletes immediately
    const deleteRes = await testApp.request("/api/auth/delete-user", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        cookie: author.cookie,
      },
      body: JSON.stringify({ password: authorPassword }),
    })
    expect(deleteRes.status).toBe(200)
    expect(await deleteRes.json()).toEqual({
      success: true,
      message: "User deleted",
    })

    // User, session, account, verification rows removed
    expect(
      await db.select().from(userTable).where(eq(userTable.id, author.userId))
    ).toHaveLength(0)
    expect(
      await db
        .select()
        .from(sessionTable)
        .where(eq(sessionTable.userId, author.userId))
    ).toHaveLength(0)
    expect(
      await db
        .select()
        .from(accountTable)
        .where(eq(accountTable.userId, author.userId))
    ).toHaveLength(0)
    expect(
      await db
        .select()
        .from(verificationTable)
        .where(eq(verificationTable.value, author.userId))
    ).toHaveLength(0)

    // Course Material read returns Deleted User & studentId: null
    const matRes = await testApp.request(`/api/course-materials/${materialId}`)
    expect(matRes.status).toBe(200)
    const matData = (await matRes.json()) as {
      studentId: string | null
      studentName: string
    }
    expect(matData.studentId).toBeNull()
    expect(matData.studentName).toBe(DELETED_USER_NAME)

    // Question detail returns Deleted User for Question & Answer, Accepted Answer preserved
    const qRes = await testApp.request(`/api/questions/${questionId}`)
    expect(qRes.status).toBe(200)
    const qData = (await qRes.json()) as {
      studentId: string | null
      studentName: string
      acceptedAnswerId: string | null
      answers: Array<{
        id: string
        studentId: string | null
        studentName: string
      }>
    }
    expect(qData.studentId).toBeNull()
    expect(qData.studentName).toBe(DELETED_USER_NAME)
    expect(qData.acceptedAnswerId).toBe(answerId)
    expect(qData.answers[0]?.studentId).toBeNull()
    expect(qData.answers[0]?.studentName).toBe(DELETED_USER_NAME)

    // Question list also returns Deleted User
    const listRes = await testApp.request(
      `/api/questions?courseId=${hierarchy.courseId}`
    )
    expect(listRes.status).toBe(200)
    const listData = (await listRes.json()) as {
      items: Array<{
        id: string
        studentId: string | null
        studentName: string
      }>
    }
    const found = listData.items.find((item) => item.id === questionId)
    expect(found?.studentId).toBeNull()
    expect(found?.studentName).toBe(DELETED_USER_NAME)

    // Editing/deleting/accepting anonymized rows returns 403
    const patchMat = await testApp.request(
      `/api/course-materials/${materialId}`,
      {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          cookie: other.cookie,
        },
        body: JSON.stringify({ title: "Hijack attempt" }),
      }
    )
    expect(patchMat.status).toBe(403)

    const delMat = await testApp.request(
      `/api/course-materials/${materialId}`,
      {
        method: "DELETE",
        headers: { cookie: other.cookie },
      }
    )
    expect(delMat.status).toBe(403)

    const patchQ = await testApp.request(`/api/questions/${questionId}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        cookie: other.cookie,
      },
      body: JSON.stringify({ title: "Hijack question" }),
    })
    expect(patchQ.status).toBe(403)

    const acceptQ = await testApp.request(
      `/api/questions/${questionId}/accept`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: other.cookie,
        },
        body: JSON.stringify({ answerId: null }),
      }
    )
    expect(acceptQ.status).toBe(403)

    const patchAns = await testApp.request(
      `/api/questions/${questionId}/answers/${answerId}`,
      {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          cookie: other.cookie,
        },
        body: JSON.stringify({ body: "Hijack answer" }),
      }
    )
    expect(patchAns.status).toBe(403)

    const delAns = await testApp.request(
      `/api/questions/${questionId}/answers/${answerId}`,
      {
        method: "DELETE",
        headers: { cookie: other.cookie },
      }
    )
    expect(delAns.status).toBe(403)
  }, 15_000)

  it("passwordless Google-only account deletion sends a verification email and deletes on callback", async () => {
    const scope = createTestScope("acct_delete_google")
    const email = scope.email("google")
    const hierarchy = await seedAcademicHierarchy({ scope })
    onTestFinished(() => cleanupStudentByEmail(email))

    const sink = new SinkEmailProvider()
    const testApp = createApp({ email: sink })
    const googleUser = await seedGoogleOnlyUser({
      email,
      name: "Google Delete Target",
    })

    const questionId = scope.id("qg")
    await db.insert(question).values({
      id: questionId,
      title: `Google Surviving Question ${scope.suffix}`,
      body: "Preserved after email-link deletion.",
      courseId: hierarchy.courseId,
      userId: googleUser.userId,
      answerCount: 0,
    })
    onTestFinished(async () => {
      await db.delete(question).where(eq(question.id, questionId))
    })

    const reqRes = await testApp.request("/api/auth/delete-user", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        cookie: googleUser.cookie,
      },
      body: JSON.stringify({ callbackURL: "/" }),
    })
    expect(reqRes.status).toBe(200)
    expect(await reqRes.json()).toEqual({
      success: true,
      message: "Verification email sent",
    })

    const messages = sink.getMessages()
    expect(messages.length).toBeGreaterThan(0)
    const deleteEmail = messages.find(
      (m) =>
        m.to.toLowerCase() === email.toLowerCase() && /delet/i.test(m.subject)
    )
    expect(deleteEmail).toBeTruthy()
    const callbackUrl = extractDeleteAccountUrl(deleteEmail!.text)

    // User still exists before clicking callback
    expect(
      await db
        .select()
        .from(userTable)
        .where(eq(userTable.id, googleUser.userId))
    ).toHaveLength(1)

    const parsed = new URL(callbackUrl)
    const callbackRes = await testApp.request(
      `${parsed.pathname}${parsed.search}`,
      {
        method: "GET",
        headers: { cookie: googleUser.cookie },
        redirect: "manual",
      }
    )
    expect([200, 302]).toContain(callbackRes.status)

    // User deleted, question preserved as Deleted User
    expect(
      await db
        .select()
        .from(userTable)
        .where(eq(userTable.id, googleUser.userId))
    ).toHaveLength(0)

    const qRes = await testApp.request(`/api/questions/${questionId}`)
    expect(qRes.status).toBe(200)
    const qData = (await qRes.json()) as {
      studentId: string | null
      studentName: string
    }
    expect(qData.studentId).toBeNull()
    expect(qData.studentName).toBe(DELETED_USER_NAME)
  })
})
