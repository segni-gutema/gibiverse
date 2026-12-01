import test from "node:test"
import assert from "node:assert/strict"
import {
  departmentQuerySchema,
  courseQuerySchema,
} from "../src/validation/academic.js"

test("departmentQuerySchema normalizes optional universityId", () => {
  const empty = departmentQuerySchema.safeParse({})
  assert.equal(empty.success, true)
  if (empty.success) {
    assert.equal(empty.data.universityId, undefined)
  }

  const blank = departmentQuerySchema.safeParse({ universityId: "   " })
  assert.equal(blank.success, true)
  if (blank.success) {
    assert.equal(blank.data.universityId, undefined)
  }

  const valid = departmentQuerySchema.safeParse({ universityId: " uni-1 " })
  assert.equal(valid.success, true)
  if (valid.success) {
    assert.equal(valid.data.universityId, "uni-1")
  }

  assert.equal(
    departmentQuerySchema.safeParse({ universityId: 123 }).success,
    false
  )
})

test("courseQuerySchema normalizes optional universityId and departmentId", () => {
  const empty = courseQuerySchema.safeParse({})
  assert.equal(empty.success, true)
  if (empty.success) {
    assert.deepEqual(empty.data, {})
  }

  const valid = courseQuerySchema.safeParse({
    universityId: " uni-1 ",
    departmentId: "",
  })
  assert.equal(valid.success, true)
  if (valid.success) {
    assert.deepEqual(valid.data, {
      universityId: "uni-1",
      departmentId: undefined,
    })
  }

  assert.equal(
    courseQuerySchema.safeParse({ universityId: ["a", "b"] }).success,
    false
  )
})
