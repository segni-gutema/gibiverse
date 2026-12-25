import { describe, expect, it } from "vitest"
import {
  decodeKeysetCursor,
  encodeKeysetCursor,
} from "../../src/utils/pagination"

describe("keyset cursor codec", () => {
  it("round-trips Date and ISO string payloads", () => {
    const date = new Date("2026-12-21T10:15:30.456Z")
    const fromDate = encodeKeysetCursor({ createdAt: date, id: "item-123" })
    const fromIso = encodeKeysetCursor({
      createdAt: date.toISOString(),
      id: "item-123",
    })

    expect(fromDate).toBe(fromIso)
    expect(fromDate).not.toMatch(/[+/=]/)
    expect(decodeKeysetCursor(fromDate)).toEqual({
      createdAt: "2026-12-21T10:15:30.456Z",
      id: "item-123",
    })
  })

  it("returns null for malformed cursors", () => {
    expect(decodeKeysetCursor("")).toBeNull()
    expect(decodeKeysetCursor("   ")).toBeNull()
    expect(decodeKeysetCursor("not-valid-base64!!!")).toBeNull()
    expect(decodeKeysetCursor("e30")).toBeNull() // {}
    expect(
      decodeKeysetCursor(btoa(JSON.stringify({ createdAt: "bad", id: "1" })))
    ).toBeNull()
    expect(
      decodeKeysetCursor(
        btoa(JSON.stringify({ createdAt: "2026-12-21T10:00:00.000Z", id: "" }))
      )
    ).toBeNull()
    expect(
      decodeKeysetCursor(
        btoa(JSON.stringify({ createdAt: "2026-12-21T10:00:00.000Z" }))
      )
    ).toBeNull()
    expect(decodeKeysetCursor(btoa("[1,2,3]"))).toBeNull()
  })
})
