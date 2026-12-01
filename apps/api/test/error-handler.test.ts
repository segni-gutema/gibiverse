import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { HTTPException } from "hono/http-exception"
import { app } from "../src/app.js"

app.get("/api/__test-unexpected-error", () => {
  throw new Error("Sensitive internal database failure")
})

app.get("/api/__test-http-exception", () => {
  throw new HTTPException(418, { message: "Teapot" })
})

describe("app.onError", () => {
  it("returns structured JSON 500 for unexpected errors without leaking internals", async () => {
    const originalConsoleError = console.error
    console.error = () => {}

    try {
      const res = await app.request("/api/__test-unexpected-error")
      assert.equal(res.status, 500)
      assert.match(res.headers.get("content-type") ?? "", /application\/json/)

      const body = (await res.json()) as { error?: string }
      assert.deepEqual(body, { error: "Internal server error" })
    } finally {
      console.error = originalConsoleError
    }
  })

  it("preserves HTTPException status and returns structured JSON", async () => {
    const res = await app.request("/api/__test-http-exception")
    assert.equal(res.status, 418)
    assert.match(res.headers.get("content-type") ?? "", /application\/json/)

    const body = (await res.json()) as { error?: string }
    assert.deepEqual(body, { error: "Teapot" })
  })
})
