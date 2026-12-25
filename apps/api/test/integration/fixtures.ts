import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import { expect, onTestFinished } from "vitest"
import { app } from "../../src/app.js"
import db from "../../src/db/index.js"
import { course, department, university } from "../../src/db/schema/academic.js"
import { user as studentTable } from "../../src/db/schema/auth.js"
import { courseMaterial } from "../../src/db/schema/course-material.js"
import { question } from "../../src/db/schema/question.js"

export type TestScope = {
  suffix: string
  id: (name: string) => string
  code: (prefix: string) => string
  email: (label?: string) => string
}

export function createTestScope(prefix: string): TestScope {
  const token = randomUUID().replaceAll("-", "").slice(0, 12)
  const suffix = `${prefix}_${token}`
  return {
    suffix,
    id: (name: string) => `${name}_${suffix}`,
    code: (tag: string) => `${tag}${token.slice(0, 6).toUpperCase()}`,
    email: (label = "student") => `${label}_${suffix}@university.edu`,
  }
}

export type SeededUniversity = {
  id: string
  name: string
}

export async function seedUniversity(options: {
  scope: TestScope
  label?: string
  name?: string
}): Promise<SeededUniversity> {
  const label = options.label ?? "uni"
  const id = options.scope.id(label)
  const name = options.name ?? `Test University ${id}`

  await db.insert(university).values({ id, name })
  onTestFinished(async () => {
    await db.delete(university).where(eq(university.id, id))
  })

  return { id, name }
}

export type SeededDepartment = {
  id: string
  name: string
  universityId: string
}

export async function seedDepartment(options: {
  scope: TestScope
  universityId: string
  label?: string
  name?: string
}): Promise<SeededDepartment> {
  const label = options.label ?? "dept"
  const id = options.scope.id(label)
  const name = options.name ?? `Test Department ${id}`

  await db.insert(department).values({
    id,
    name,
    universityId: options.universityId,
  })
  onTestFinished(async () => {
    await db.delete(department).where(eq(department.id, id))
  })

  return { id, name, universityId: options.universityId }
}

export type SeededCourse = {
  id: string
  name: string
  code: string
  universityId: string
  departmentId: string
}

export async function seedCourse(options: {
  scope: TestScope
  universityId: string
  departmentId: string
  label?: string
  name?: string
  codeTag?: string
}): Promise<SeededCourse> {
  const label = options.label ?? "course"
  const id = options.scope.id(label)
  const name = options.name ?? `Test Course ${id}`
  const code = options.scope.code(options.codeTag ?? "TST")

  await db.insert(course).values({
    id,
    name,
    code,
    universityId: options.universityId,
    departmentId: options.departmentId,
  })
  onTestFinished(async () => {
    await db.delete(course).where(eq(course.id, id))
  })

  return {
    id,
    name,
    code,
    universityId: options.universityId,
    departmentId: options.departmentId,
  }
}

export type SeededAcademicHierarchy = {
  universityId: string
  universityName: string
  departmentId: string
  departmentName: string
  courseId: string
  courseName: string
  courseCode: string
}

export async function seedAcademicHierarchy(options: {
  scope: TestScope
  universityName?: string
  departmentName?: string
  courseName?: string
  courseCodeTag?: string
}): Promise<SeededAcademicHierarchy> {
  const uni = await seedUniversity({
    scope: options.scope,
    name: options.universityName,
  })
  const dept = await seedDepartment({
    scope: options.scope,
    universityId: uni.id,
    name: options.departmentName,
  })
  const crs = await seedCourse({
    scope: options.scope,
    universityId: uni.id,
    departmentId: dept.id,
    name: options.courseName,
    codeTag: options.courseCodeTag,
  })

  return {
    universityId: uni.id,
    universityName: uni.name,
    departmentId: dept.id,
    departmentName: dept.name,
    courseId: crs.id,
    courseName: crs.name,
    courseCode: crs.code,
  }
}

export type SeededStudent = {
  id: string
  name: string
  email: string
}

export async function seedStudent(options: {
  scope: TestScope
  label?: string
  name?: string
}): Promise<SeededStudent> {
  const label = options.label ?? "student"
  const id = options.scope.id(label)
  const name = options.name ?? `Test Student ${label}`
  const email = options.scope.email(label)

  await db.insert(studentTable).values({
    id,
    name,
    email,
    emailVerified: true,
  })
  onTestFinished(async () => {
    await db.delete(studentTable).where(eq(studentTable.id, id))
  })

  return { id, name, email }
}

export type AuthenticatedStudent = {
  userId: string
  cookie: string
  email: string
  name: string
}

export async function createAuthenticatedStudent(options: {
  scope: TestScope
  label?: string
  name?: string
  password?: string
}): Promise<AuthenticatedStudent> {
  const label = options.label ?? "student"
  const email = options.scope.email(label)
  const name = options.name ?? `Test Student ${label}`
  const password = options.password ?? "TestPassword123!"

  const signUpRes = await app.request("/api/auth/sign-up/email", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, email, password }),
  })
  expect(signUpRes.status).toBe(200)
  const signUpBody = (await signUpRes.json()) as {
    user?: { id: string }
  }
  const userId = signUpBody.user?.id
  expect(userId).toBeTruthy()

  onTestFinished(async () => {
    await db.delete(studentTable).where(eq(studentTable.id, userId!))
  })

  // Mark seeded test Student as email-verified so they can sign in
  await db
    .update(studentTable)
    .set({ emailVerified: true })
    .where(eq(studentTable.id, userId!))

  const signInRes = await app.request("/api/auth/sign-in/email", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  })
  expect(signInRes.status).toBe(200)
  const setCookie = signInRes.headers.get("set-cookie")
  expect(setCookie).toBeTruthy()
  const cookie = setCookie!.split(";")[0]!

  return {
    userId: userId!,
    cookie,
    email,
    name,
  }
}

export async function cleanupStudentByEmail(email: string) {
  await db.delete(studentTable).where(eq(studentTable.email, email))
}

export type SeededCourseMaterial = {
  id: string
  title: string
  courseId: string
  userId: string
}

export async function seedCourseMaterial(options: {
  scope: TestScope
  courseId: string
  userId: string
  label?: string
  title?: string
  courseMaterialType?: "exam" | "notes" | "slides"
  academicPeriod?: string
  fileName?: string
  fileSize?: number
  createdAt?: Date
}): Promise<SeededCourseMaterial> {
  const label = options.label ?? "mat"
  const id = options.scope.id(label)
  const title = options.title ?? `Test Material ${id}`
  const fileName = options.fileName ?? "notes.pdf"

  await db.insert(courseMaterial).values({
    id,
    title,
    courseMaterialType: options.courseMaterialType ?? "notes",
    academicPeriod: options.academicPeriod ?? "2026/2027 semester 1",
    filePath: `course-materials/${id}/${fileName}`,
    fileName,
    fileSize: options.fileSize ?? 1024,
    mimeType: "application/pdf",
    courseId: options.courseId,
    userId: options.userId,
    ...(options.createdAt ? { createdAt: options.createdAt } : {}),
  })
  onTestFinished(async () => {
    await db.delete(courseMaterial).where(eq(courseMaterial.id, id))
  })

  return {
    id,
    title,
    courseId: options.courseId,
    userId: options.userId,
  }
}

export type SeededQuestion = {
  id: string
  title: string
  body: string
  courseId: string
  userId: string
}

export async function seedQuestion(options: {
  scope: TestScope
  courseId: string
  userId: string
  label?: string
  title?: string
  body?: string
  answerCount?: number
  createdAt?: Date
}): Promise<SeededQuestion> {
  const label = options.label ?? "q"
  const id = options.scope.id(label)
  const title = options.title ?? `Test Question ${id}`
  const body = options.body ?? "Test question body"

  await db.insert(question).values({
    id,
    title,
    body,
    courseId: options.courseId,
    userId: options.userId,
    ...(options.answerCount !== undefined
      ? { answerCount: options.answerCount }
      : {}),
    ...(options.createdAt ? { createdAt: options.createdAt } : {}),
  })
  onTestFinished(async () => {
    await db.delete(question).where(eq(question.id, id))
  })

  return {
    id,
    title,
    body,
    courseId: options.courseId,
    userId: options.userId,
  }
}
