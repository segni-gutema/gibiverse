import { describe, expect, it } from "vitest"
import {
  signUploadToken,
  verifyUploadToken,
} from "../../src/modules/course-materials/upload-token.js"
import { hasValidMagicBytes } from "../../src/modules/course-materials/magic-bytes.js"

const SECRET = "test-upload-token-secret-32-bytes"

describe("upload-token", () => {
  it("signs and verifies a valid upload token", () => {
    const now = 1_700_000_000
    const token = signUploadToken(
      {
        studentId: "stu_1",
        pendingKey: "pending/course-materials/stu_1/up_1/notes.pdf",
        fileName: "notes.pdf",
        mimeType: "application/pdf",
        fileSize: 2048,
        expiresAt: now + 1800,
      },
      SECRET
    )

    const result = verifyUploadToken(token, SECRET, now)
    expect(result).toEqual({
      ok: true,
      payload: {
        studentId: "stu_1",
        pendingKey: "pending/course-materials/stu_1/up_1/notes.pdf",
        fileName: "notes.pdf",
        mimeType: "application/pdf",
        fileSize: 2048,
        expiresAt: now + 1800,
      },
    })
  })

  it("rejects tampered signature, wrong secret, malformed format, and expired token", () => {
    const now = 1_700_000_000
    const token = signUploadToken(
      {
        studentId: "stu_1",
        pendingKey: "pending/course-materials/stu_1/up_1/notes.pdf",
        fileName: "notes.pdf",
        mimeType: "application/pdf",
        fileSize: 2048,
        expiresAt: now + 60,
      },
      SECRET
    )

    expect(verifyUploadToken("not-a-token", SECRET, now).ok).toBe(false)
    expect(verifyUploadToken(token, "wrong-secret", now).ok).toBe(false)
    expect(verifyUploadToken(`${token}x`, SECRET, now).ok).toBe(false)
    expect(verifyUploadToken(token, SECRET, now + 61).ok).toBe(false)
  })
})

describe("magic-bytes", () => {
  it("accepts valid PDF and ZIP/Office headers and rejects spoofed bytes", () => {
    expect(hasValidMagicBytes(".pdf", Buffer.from("%PDF-1.7 hello"))).toBe(true)
    expect(
      hasValidMagicBytes(".pdf", Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    ).toBe(false)
    expect(hasValidMagicBytes(".pdf", Buffer.from("%PD"))).toBe(false)

    const zipHeader = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00])
    expect(hasValidMagicBytes(".docx", zipHeader)).toBe(true)
    expect(hasValidMagicBytes(".pptx", zipHeader)).toBe(true)
    expect(hasValidMagicBytes(".docx", Buffer.from("%PDF-1.4"))).toBe(false)
    expect(hasValidMagicBytes(".pptx", Buffer.from("not-a-zip"))).toBe(false)
  })
})
