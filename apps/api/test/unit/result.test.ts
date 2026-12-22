import { describe, expect, it } from "vitest"
import { statusFor } from "../../src/lib/result.js"

describe("statusFor", () => {
  it("maps domain error codes to HTTP status codes", () => {
    expect(statusFor({ code: "validation", message: "bad input" })).toBe(400)
    expect(statusFor({ code: "forbidden", message: "denied" })).toBe(403)
    expect(statusFor({ code: "not_found", message: "missing" })).toBe(404)
    expect(statusFor({ code: "conflict", message: "has answers" })).toBe(409)
  })
})
