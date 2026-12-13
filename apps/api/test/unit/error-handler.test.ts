import { describe, expect, it, vi } from "vitest"
import { HTTPException } from "hono/http-exception"
import { app } from "../../src/app.js"

app.get("/api/__test-unexpected-error", () => {
  throw new Error("Sensitive internal database failure")
})

app.get("/api/__test-http-exception", () => {
  throw new HTTPException(418, { message: "Teapot" })
})

describe("app.onError", () => {
  it("returns structured JSON 500 for unexpected errors without leaking internals", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    try {
      const res = await app.request("/api/__test-unexpected-error")
      expect(res.status).toBe(500)
      expect(res.headers.get("content-type") ?? "").toMatch(/application\/json/)

      const body = (await res.json()) as { error?: string }
      expect(body).toEqual({ error: "Internal server error" })
    } finally {
      errorSpy.mockRestore()
    }
  })

  it("preserves HTTPException status and returns structured JSON", async () => {
    const res = await app.request("/api/__test-http-exception")
    expect(res.status).toBe(418)
    expect(res.headers.get("content-type") ?? "").toMatch(/application\/json/)

    const body = (await res.json()) as { error?: string }
    expect(body).toEqual({ error: "Teapot" })
  })
})
