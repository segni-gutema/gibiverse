import { describe, expect, it } from "vitest"
import db from "../../src/db/index.js"
import * as schema from "../../src/db/schema/index.js"

describe("Drizzle schema barrel", () => {
  it("exports all Drizzle tables and relations", () => {
    const expectedExports = [
      "university",
      "department",
      "course",
      "universityRelations",
      "departmentRelations",
      "courseRelations",
      "user",
      "session",
      "account",
      "verification",
      "userRelations",
      "sessionRelations",
      "accountRelations",
      "courseMaterial",
      "courseMaterialRelations",
      "question",
      "answer",
      "questionRelations",
      "answerRelations",
      "vote",
      "voteRelations",
    ] as const

    for (const name of expectedExports) {
      expect(name in schema, `Expected ${name} to be exported`).toBe(true)
    }
  })

  it("wires schema into db client for relational queries", () => {
    const queryableTables = [
      "university",
      "department",
      "course",
      "user",
      "session",
      "account",
      "verification",
      "courseMaterial",
      "question",
      "answer",
      "vote",
    ] as const

    for (const table of queryableTables) {
      expect(
        typeof db.query[table]?.findMany,
        `Expected db.query.${table}.findMany to be wired`
      ).toBe("function")
    }
  })
})
