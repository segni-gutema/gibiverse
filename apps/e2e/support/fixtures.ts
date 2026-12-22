import {
  test as base,
  expect,
  request as playwrightRequest,
} from "@playwright/test"
import {
  closeDbPool,
  deleteStudentsByEmails,
  markStudentEmailVerified,
} from "./db.js"
import { webBaseUrl } from "./env.js"
import { createStudentCredentials, type StudentCredentials } from "./student.js"

type E2eFixtures = {
  studentCredentials: StudentCredentials
  registerCleanupEmail: (email: string) => void
  seedStudent: (
    overrides?: Partial<StudentCredentials>
  ) => Promise<StudentCredentials>
}

export const test = base.extend<E2eFixtures>({
  registerCleanupEmail: async ({}, use) => {
    const emails: string[] = []
    await use((email: string) => {
      if (!emails.includes(email)) {
        emails.push(email)
      }
    })
    await deleteStudentsByEmails(emails)
  },

  studentCredentials: async ({ registerCleanupEmail }, use) => {
    const student = createStudentCredentials()
    registerCleanupEmail(student.email)
    await use(student)
  },

  seedStudent: async ({ registerCleanupEmail }, use) => {
    await use(async (overrides: Partial<StudentCredentials> = {}) => {
      const student = createStudentCredentials(overrides)
      registerCleanupEmail(student.email)

      // Use an isolated API context so seeding a Student does not set auth
      // cookies on the test's browser `page`.
      const apiContext = await playwrightRequest.newContext({
        baseURL: webBaseUrl,
      })
      try {
        const response = await apiContext.post("/api/auth/sign-up/email", {
          data: {
            name: student.name,
            email: student.email,
            password: student.password,
          },
        })

        expect(
          response.ok(),
          `Expected Student sign-up API to succeed (${response.status()})`
        ).toBe(true)

        await markStudentEmailVerified(student.email)
      } finally {
        await apiContext.dispose()
      }

      return student
    })
  },
})

test.afterAll(async () => {
  await closeDbPool()
})

export { expect }
