import { z } from "zod"
import {
  ATTACHMENT_ALLOWED_EXTENSIONS,
  ATTACHMENT_MIME_BY_EXT,
  MAX_ATTACHMENT_ALT_TEXT_LENGTH,
  MAX_ATTACHMENT_SIZE_BYTES,
  MAX_ATTACHMENT_SIZE_MB,
  MAX_ATTACHMENTS_PER_TARGET,
  type AttachmentExtension,
} from "../types/attachment"
import { formatBytes } from "../utils/course-material"

export type AttachmentFileLike = {
  name: string
  size: number
  type: string
}

export type AttachmentFileValidationResult = {
  valid: boolean
  error?: string
  normalizedMimeType?: string
  extension?: AttachmentExtension
}

export function getAttachmentExtension(
  fileName: string
): AttachmentExtension | null {
  const lower = fileName.trim().toLowerCase()
  for (const ext of ATTACHMENT_ALLOWED_EXTENSIONS) {
    if (lower.endsWith(ext)) {
      return ext
    }
  }
  return null
}

export function normalizeAttachmentMimeType(
  fileName: string,
  mimeType: string
): string | null {
  const ext = getAttachmentExtension(fileName)
  if (!ext) return null
  const expectedMime = ATTACHMENT_MIME_BY_EXT[ext]
  const normalizedInput = mimeType.trim().toLowerCase()
  if (
    normalizedInput === "" ||
    normalizedInput === "application/octet-stream" ||
    normalizedInput === expectedMime
  ) {
    return expectedMime
  }
  return null
}

export function validateAttachmentFile(
  file: AttachmentFileLike
): AttachmentFileValidationResult {
  if (!Number.isFinite(file.size) || file.size < 0) {
    return { valid: false, error: "Attachment file size cannot be negative." }
  }

  if (file.size === 0) {
    return { valid: false, error: "Attachment is empty (0 bytes)." }
  }

  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return {
      valid: false,
      error: `Attachment size (${formatBytes(file.size)}) exceeds the maximum allowed limit of ${MAX_ATTACHMENT_SIZE_MB} MB.`,
    }
  }

  const trimmedName = file.name.trim()
  const lower = trimmedName.toLowerCase()
  const lastDot = lower.lastIndexOf(".")
  const rawExtension = lastDot >= 0 ? lower.slice(lastDot) : "unknown"
  const ext = getAttachmentExtension(trimmedName)

  if (!ext) {
    return {
      valid: false,
      error: `Unsupported Attachment format (${rawExtension || "unknown"}). Allowed formats: PNG, JPEG, WebP.`,
    }
  }

  const normalizedMimeType = normalizeAttachmentMimeType(trimmedName, file.type)
  if (!normalizedMimeType) {
    const expectedMime = ATTACHMENT_MIME_BY_EXT[ext]
    return {
      valid: false,
      error: `Attachment MIME type (${file.type}) does not match extension ${ext} (expected ${expectedMime}).`,
    }
  }

  return {
    valid: true,
    extension: ext,
    normalizedMimeType,
  }
}

export const attachmentAltTextSchema = z
  .string()
  .trim()
  .max(
    MAX_ATTACHMENT_ALT_TEXT_LENGTH,
    `Alt text must be at most ${MAX_ATTACHMENT_ALT_TEXT_LENGTH} characters`
  )

export const attachmentUploadInputSchema = z.object({
  uploadToken: z.string().trim().min(1, "Upload token is required"),
  altText: attachmentAltTextSchema.optional(),
})

export type AttachmentUploadInput = z.infer<typeof attachmentUploadInputSchema>

export const attachmentsInputSchema = z
  .array(attachmentUploadInputSchema)
  .max(
    MAX_ATTACHMENTS_PER_TARGET,
    `At most ${MAX_ATTACHMENTS_PER_TARGET} Attachments are allowed`
  )

export const attachmentUploadIntentSchema = z
  .object({
    fileName: z.string().trim().min(1, "File name is required"),
    mimeType: z.string().trim(),
    fileSize: z
      .number()
      .int("Attachment file size must be a whole number of bytes")
      .min(1, "Attachment is empty (0 bytes).")
      .max(
        MAX_ATTACHMENT_SIZE_BYTES,
        `Attachment size exceeds the maximum allowed limit of ${MAX_ATTACHMENT_SIZE_MB} MB.`
      ),
  })
  .superRefine((data, ctx) => {
    const validation = validateAttachmentFile({
      name: data.fileName,
      size: data.fileSize,
      type: data.mimeType,
    })
    if (!validation.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: validation.error ?? "Invalid Attachment",
        path: ["fileName"],
      })
    }
  })

export type AttachmentUploadIntentInput = z.infer<
  typeof attachmentUploadIntentSchema
>
