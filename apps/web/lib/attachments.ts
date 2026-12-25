import type { AttachmentSummary } from "@gibiverse/shared/types"

export type AttachmentDisplayItem = Pick<
  AttachmentSummary,
  "id" | "url" | "altText" | "sortOrder"
> &
  Partial<Pick<AttachmentSummary, "expiresAt" | "mimeType" | "fileSize">>

export function questionAttachmentFallbackAltText(
  index: number,
  questionTitle: string
): string {
  const title = questionTitle.trim() || "question"
  return `Attachment ${index + 1} for ${title}`
}

export function answerAttachmentFallbackAltText(
  index: number,
  authorName: string
): string {
  const author = authorName.trim() || "student"
  return `Attachment ${index + 1} for answer by ${author}`
}

export function getAttachmentAltText(
  attachment: Pick<AttachmentDisplayItem, "altText">,
  fallback: string
): string {
  const trimmed = attachment.altText?.trim()
  return trimmed && trimmed.length > 0 ? trimmed : fallback
}

export function getAttachmentCaption(
  attachment: Pick<AttachmentDisplayItem, "altText">
): string | null {
  const trimmed = attachment.altText?.trim()
  return trimmed && trimmed.length > 0 ? trimmed : null
}
