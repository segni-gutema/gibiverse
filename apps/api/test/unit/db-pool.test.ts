import { describe, expect, it, vi } from "vitest"
import { pool } from "../../src/db/index.js"

describe("PostgreSQL pool hardening", () => {
  it("configures Neon-safe pool limits and timeouts", () => {
    expect(pool.options.max).toBe(10)
    expect(pool.options.idleTimeoutMillis).toBe(30_000)
    expect(pool.options.connectionTimeoutMillis).toBe(15_000)
  })

  it("handles idle client error events without crashing the process", () => {
    expect(pool.listenerCount("error")).toBeGreaterThan(0)

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      const idleError = new Error("Connection terminated unexpectedly")
      expect(() => {
        pool.emit("error", idleError, {} as never)
      }).not.toThrow()
      expect(errorSpy).toHaveBeenCalled()
    } finally {
      errorSpy.mockRestore()
    }
  })
})
