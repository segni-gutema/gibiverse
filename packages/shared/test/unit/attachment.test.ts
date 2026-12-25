import { describe, expect, it } from "vitest"
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_ALLOWED_EXTENSIONS,
  ATTACHMENT_ALLOWED_MIME_TYPES,
  ATTACHMENT_MIME_BY_EXT,
  MAX_ATTACHMENT_ALT_TEXT_LENGTH,
  MAX_ATTACHMENT_SIZE_BYTES,
  MAX_ATTACHMENT_SIZE_MB,
  MAX_ATTACHMENTS_PER_TARGET,
} from "../../src/types/attachment.js"
import {
  attachmentAltTextSchema,
  attachmentUploadInputSchema,
  attachmentUploadIntentSchema,
  attachmentsInputSchema,
  getAttachmentExtension,
  normalizeAttachmentMimeType,
  validateAttachmentFile,
} from "../../src/validation/attachment.js"
import { askQuestionSchema, postAnswerSchema } from "../../src/validation/qa.js"

describe("Attachment types and constants", () => {
  it("defines scoped image allowlists and limits", () => {
    expect(ATTACHMENT_ALLOWED_EXTENSIONS).toEqual([
      ".png",
      ".jpg",
      ".jpeg",
      ".webp",
    ])
    expect(ATTACHMENT_ALLOWED_MIME_TYPES).toEqual([
      "image/png",
      "image/jpeg",
      "image/webp",
    ])
    expect(ATTACHMENT_MIME_BY_EXT[".jpeg"]).toBe("image/jpeg")
    expect(ATTACHMENT_MIME_BY_EXT[".webp"]).toBe("image/webp")
    expect(ATTACHMENT_ACCEPT).toBe(".png,.jpg,.jpeg,.webp")
    expect(MAX_ATTACHMENT_SIZE_MB).toBe(5)
    expect(MAX_ATTACHMENT_SIZE_BYTES).toBe(5 * 1024 * 1024)
    expect(MAX_ATTACHMENTS_PER_TARGET).toBe(4)
    expect(MAX_ATTACHMENT_ALT_TEXT_LENGTH).toBe(300)
  })
})

describe("Attachment file validation", () => {
  it("accepts PNG, JPEG, and WebP files with matching MIME types", () => {
    const files = [
      { name: "diagram.png", size: 1024, type: "image/png" },
      { name: "photo.JPG", size: 2048, type: "image/jpeg" },
      { name: "scan.jpeg", size: 4096, type: "image/jpeg" },
      { name: "graph.webp", size: 8192, type: "image/webp" },
      { name: "fallback.png", size: 100, type: "application/octet-stream" },
      { name: "empty-mime.png", size: 100, type: "" },
    ]

    for (const file of files) {
      const result = validateAttachmentFile(file)
      expect(result.valid).toBe(true)
      expect(result.normalizedMimeType).toBeDefined()
    }
  })

  it("rejects SVG, GIF, PDFs, arbitrary extensions, mismatched MIME types, and empty/oversized files", () => {
    const invalidFiles = [
      { name: "icon.svg", size: 100, type: "image/svg+xml" },
      { name: "anim.gif", size: 100, type: "image/gif" },
      { name: "notes.pdf", size: 100, type: "application/pdf" },
      { name: "script.js", size: 100, type: "text/javascript" },
      { name: "no-extension", size: 100, type: "image/png" },
      { name: "diagram.png", size: 100, type: "image/jpeg" },
      { name: "diagram.png", size: 100, type: "image/svg+xml" },
      { name: "diagram.png", size: 0, type: "image/png" },
      { name: "diagram.png", size: -1, type: "image/png" },
      {
        name: "diagram.png",
        size: MAX_ATTACHMENT_SIZE_BYTES + 1,
        type: "image/png",
      },
    ]

    for (const file of invalidFiles) {
      const result = validateAttachmentFile(file)
      expect(result.valid).toBe(false)
      expect(result.error).toBeTruthy()
    }
  })

  it("extends the max size boundary and normalizes extensions and MIME types", () => {
    expect(
      validateAttachmentFile({
        name: "exact.png",
        size: MAX_ATTACHMENT_SIZE_BYTES,
        type: "image/png",
      }).valid
    ).toBe(true)
    expect(getAttachmentExtension("  Diagram.WEBP ")).toBe(".webp")
    expect(getAttachmentExtension("diagram.svg")).toBeNull()
    expect(normalizeAttachmentMimeType("photo.jpeg", "image/jpeg")).toBe(
      "image/jpeg"
    )
    expect(normalizeAttachmentMimeType("photo.jpeg", "image/png")).toBeNull()
    expect(
      normalizeAttachmentMimeType("photo.jpeg", "application/octet-stream")
    ).toBe("image/jpeg")
  })
})

describe("Attachment validation schemas", () => {
  it("trims alt text and enforces the 300-char limit", () => {
    const trimmed = attachmentAltTextSchema.safeParse("  circuit diagram  ")
    expect(trimmed.success).toBe(true)
    if (trimmed.success) {
      expect(trimmed.data).toBe("circuit diagram")
    }

    expect(attachmentAltTextSchema.safeParse("a".repeat(300)).success).toBe(
      true
    )
    expect(attachmentAltTextSchema.safeParse("a".repeat(301)).success).toBe(
      false
    )
    expect(
      attachmentAltTextSchema.safeParse(`  ${"a".repeat(300)}  `).success
    ).toBe(true)
  })

  it("validates upload inputs and caps attachments at four", () => {
    const validAttachment = {
      uploadToken: "token.signature",
      altText: "  Diagram  ",
    }
    const parsed = attachmentUploadInputSchema.safeParse(validAttachment)
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.altText).toBe("Diagram")
    }

    expect(
      attachmentsInputSchema.safeParse(
        Array.from({ length: 4 }, (_, index) => ({
          uploadToken: `token-${index}.signature`,
        }))
      ).success
    ).toBe(true)
    expect(
      attachmentsInputSchema.safeParse(
        Array.from({ length: 5 }, (_, index) => ({
          uploadToken: `token-${index}.signature`,
        }))
      ).success
    ).toBe(false)
  })

  it("validates upload intents for extension, MIME, and size", () => {
    expect(
      attachmentUploadIntentSchema.safeParse({
        fileName: "diagram.png",
        mimeType: "image/png",
        fileSize: 1024,
      }).success
    ).toBe(true)
    expect(
      attachmentUploadIntentSchema.safeParse({
        fileName: "diagram.svg",
        mimeType: "image/svg+xml",
        fileSize: 1024,
      }).success
    ).toBe(false)
    expect(
      attachmentUploadIntentSchema.safeParse({
        fileName: "diagram.png",
        mimeType: "image/png",
        fileSize: 0,
      }).success
    ).toBe(false)
    expect(
      attachmentUploadIntentSchema.safeParse({
        fileName: "diagram.png",
        mimeType: "image/png",
        fileSize: MAX_ATTACHMENT_SIZE_BYTES + 1,
      }).success
    ).toBe(false)
    expect(
      attachmentUploadIntentSchema.safeParse({
        fileName: "diagram.png",
        mimeType: "image/png",
        fileSize: 12.5,
      }).success
    ).toBe(false)
  })

  it("accepts optional attachments on Question and Answer payloads", () => {
    const attachment = {
      uploadToken: "token.signature",
      altText: "  Diagram  ",
    }
    const question = askQuestionSchema.safeParse({
      title: "Question",
      body: "Body",
      courseId: "course-1",
      attachments: [attachment],
    })
    expect(question.success).toBe(true)
    if (question.success) {
      expect(question.data.attachments).toEqual([
        { uploadToken: "token.signature", altText: "Diagram" },
      ])
    }

    const answer = postAnswerSchema.safeParse({
      body: "Answer",
      attachments: [attachment],
    })
    expect(answer.success).toBe(true)

    expect(
      askQuestionSchema.safeParse({
        title: "Question",
        body: "Body",
        courseId: "course-1",
        attachments: Array.from({ length: 5 }, () => attachment),
      }).success
    ).toBe(false)
    expect(
      postAnswerSchema.safeParse({
        body: "Answer",
        attachments: Array.from({ length: 5 }, () => attachment),
      }).success
    ).toBe(false)
  })
})
