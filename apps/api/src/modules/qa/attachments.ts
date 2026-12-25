import { sql } from "drizzle-orm"
import {
  MAX_ATTACHMENT_ALT_TEXT_LENGTH,
  MAX_ATTACHMENTS_PER_TARGET,
} from "@gibiverse/shared/types"
import {
  validateAttachmentFile,
  type AttachmentUploadInput,
} from "@gibiverse/shared/validation"
import { question } from "../../db/schema/question.js"
import { qaAttachment } from "../../db/schema/qa-attachment.js"
import { err, ok, type Result, type StudentIdentity } from "../../lib/result.js"
import { sanitizeFileName } from "../../storage/signing.js"
import type { StorageProvider } from "../../storage/types.js"
import { verifyUploadToken } from "../course-materials/upload-token.js"

export const UPLOAD_URL_TTL_SECONDS = 15 * 60
export const UPLOAD_TOKEN_TTL_SECONDS = 30 * 60
export const READ_URL_TTL_SECONDS = 15 * 60

export const questionAttachmentCountSql = sql<number>`COALESCE((SELECT COUNT(*)::int FROM ${qaAttachment} WHERE ${qaAttachment.questionId} = ${question.id}), 0)`

export type AttachmentTarget = "question" | "answer"

export type AttachmentUploadIntentResult = {
  uploadUrl: string
  uploadToken: string
  expiresAt: string
}

export type PreparedAttachment = {
  pendingKey: string
  fileName: string
  mimeType: string
  fileSize: number
  altText: string | null
  safeName: string
}

export function normalizeAttachmentAltText(
  value: string | null | undefined
): Result<string | null> {
  if (value === undefined || value === null) {
    return ok(null)
  }
  const trimmed = value.trim()
  if (trimmed.length === 0) {
    return ok(null)
  }
  if (trimmed.length > MAX_ATTACHMENT_ALT_TEXT_LENGTH) {
    return err(
      "validation",
      `Alt text must be at most ${MAX_ATTACHMENT_ALT_TEXT_LENGTH} characters`
    )
  }
  return ok(trimmed)
}

export async function deletePendingKeysBestEffort(
  storage: StorageProvider,
  keys: string[]
): Promise<void> {
  for (const key of keys) {
    try {
      await storage.delete(key)
    } catch (cleanupError) {
      console.error("Failed to delete pending Attachment object:", {
        pendingKey: key,
        error: cleanupError,
      })
    }
  }
}

export async function deletePromotedKeysBestEffort(
  storage: StorageProvider,
  keys: string[]
): Promise<void> {
  for (const key of keys) {
    try {
      await storage.delete(key)
    } catch (cleanupError) {
      console.error(
        "Failed to delete promoted Attachment object after rollback:",
        { storageKey: key, error: cleanupError }
      )
    }
  }
}

export async function deleteRemovedAttachmentKeysBestEffort(
  storage: StorageProvider,
  params: {
    keys: string[]
    entityType: AttachmentTarget
    entityId: string
    questionId?: string
  }
): Promise<void> {
  for (const key of params.keys) {
    try {
      await storage.delete(key)
    } catch (deleteError) {
      console.error(
        "Failed to delete removed Attachment object from storage:",
        {
          entityType: params.entityType,
          entityId: params.entityId,
          ...(params.questionId ? { questionId: params.questionId } : {}),
          storageKey: key,
          error: deleteError,
        }
      )
    }
  }
}

export async function prepareAttachments(params: {
  storage: StorageProvider
  signingSecret: string
  student: StudentIdentity
  attachments: AttachmentUploadInput[] | undefined
}): Promise<Result<PreparedAttachment[]>> {
  const { storage, signingSecret, student } = params
  const attachments = params.attachments ?? []

  if (attachments.length > MAX_ATTACHMENTS_PER_TARGET) {
    return err(
      "validation",
      `At most ${MAX_ATTACHMENTS_PER_TARGET} Attachments are allowed`
    )
  }

  const prepared: PreparedAttachment[] = []
  const seenPendingKeys = new Set<string>()

  for (const attachment of attachments) {
    const verified = verifyUploadToken(attachment.uploadToken, signingSecret)
    if (!verified.ok) {
      return err("validation", verified.error)
    }

    const token = verified.payload
    if (token.studentId !== student.id) {
      return err("forbidden", "Upload token does not belong to this user")
    }

    const fileValidation = validateAttachmentFile({
      name: token.fileName,
      size: token.fileSize,
      type: token.mimeType,
    })
    if (!fileValidation.valid || !fileValidation.normalizedMimeType) {
      return err("validation", fileValidation.error ?? "Invalid Attachment")
    }

    if (!Number.isInteger(token.fileSize)) {
      return err("validation", "Invalid upload token payload")
    }

    const safeName = sanitizeFileName(token.fileName)
    const expectedPrefix = `pending/qa-attachments/${student.id}/`
    if (
      !token.pendingKey.startsWith(expectedPrefix) ||
      !token.pendingKey.endsWith(`/${safeName}`)
    ) {
      return err("validation", "Invalid upload token payload")
    }

    if (seenPendingKeys.has(token.pendingKey)) {
      return err("validation", "Duplicate Attachment upload token")
    }
    seenPendingKeys.add(token.pendingKey)

    const altText = normalizeAttachmentAltText(attachment.altText)
    if (!altText.ok) {
      return err(altText.error.code, altText.error.message)
    }

    const head = await storage.head(token.pendingKey)
    if (!head) {
      return err("validation", "Uploaded Attachment not found in storage")
    }
    if (head.size !== token.fileSize) {
      await deletePendingKeysBestEffort(storage, [token.pendingKey])
      return err(
        "validation",
        "Uploaded Attachment size does not match upload intent"
      )
    }
    if (
      head.contentType &&
      head.contentType.trim().toLowerCase() !==
        fileValidation.normalizedMimeType
    ) {
      await deletePendingKeysBestEffort(storage, [token.pendingKey])
      return err(
        "validation",
        "Uploaded Attachment content type does not match upload intent"
      )
    }

    prepared.push({
      pendingKey: token.pendingKey,
      fileName: token.fileName,
      mimeType: fileValidation.normalizedMimeType,
      fileSize: token.fileSize,
      altText: altText.data,
      safeName,
    })
  }

  return ok(prepared)
}
