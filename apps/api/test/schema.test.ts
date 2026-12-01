import { describe, it } from "node:test"
import assert from "node:assert/strict"
import db from "../src/db/index.js"
import * as schema from "../src/db/schema/index.js"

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
      assert.ok(name in schema, `Expected ${name} to be exported from schema`)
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
      assert.equal(
        typeof db.query[table]?.findMany,
        "function",
        `Expected db.query.${table}.findMany to be wired`
      )
    }
  })
})
