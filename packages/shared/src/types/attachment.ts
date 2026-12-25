/**
 * Image-only Q&A Attachment limits and allowlists (ADR 0016).
 */
export const ATTACHMENT_ALLOWED_EXTENSIONS = [
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
] as const

export type AttachmentExtension = (typeof ATTACHMENT_ALLOWED_EXTENSIONS)[number]

export const ATTACHMENT_MIME_BY_EXT: Record<AttachmentExtension, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
}

export const ATTACHMENT_ALLOWED_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const

export const ATTACHMENT_ACCEPT = ATTACHMENT_ALLOWED_EXTENSIONS.join(",")

export const MAX_ATTACHMENT_SIZE_MB = 5
export const MAX_ATTACHMENT_SIZE_BYTES = MAX_ATTACHMENT_SIZE_MB * 1024 * 1024
export const MAX_ATTACHMENTS_PER_TARGET = 4
export const MAX_ATTACHMENTS_PER_QUESTION = MAX_ATTACHMENTS_PER_TARGET
export const MAX_ATTACHMENTS_PER_ANSWER = MAX_ATTACHMENTS_PER_TARGET
export const MAX_ATTACHMENT_ALT_TEXT_LENGTH = 300

export type AttachmentSummary = {
  id: string
  url: string
  expiresAt: string
  mimeType: string
  fileSize: number
  altText: string | null
  sortOrder: number
}
