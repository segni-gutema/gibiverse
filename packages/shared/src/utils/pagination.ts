export type KeysetCursorPayload = {
  createdAt: string
  id: string
}

const BASE64URL_REGEX = /^[A-Za-z0-9\-_]+$/
const ISO_TIMESTAMP_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?Z$/

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input)
  let binary = ""
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "")
}

function fromBase64Url(input: string): string | null {
  if (!BASE64URL_REGEX.test(input)) {
    return null
  }
  const padded = input + "=".repeat((4 - (input.length % 4)) % 4)
  const base64 = padded.replace(/-/g, "+").replace(/_/g, "/")
  try {
    const binary = atob(base64)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i)
    }
    return new TextDecoder().decode(bytes)
  } catch {
    return null
  }
}

/**
 * Encodes a `(createdAt, id)` keyset cursor as an opaque base64url string.
 */
export function encodeKeysetCursor(payload: {
  createdAt: string | Date
  id: string
}): string {
  const date =
    typeof payload.createdAt === "string"
      ? new Date(payload.createdAt)
      : payload.createdAt
  const iso = date.toISOString()
  return toBase64Url(JSON.stringify({ createdAt: iso, id: payload.id }))
}

/**
 * Decodes and strictly validates an opaque base64url keyset cursor.
 * Returns `null` when the cursor is malformed.
 */
export function decodeKeysetCursor(raw: string): KeysetCursorPayload | null {
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    return null
  }
  const decoded = fromBase64Url(trimmed)
  if (decoded === null) {
    return null
  }
  try {
    const parsed: unknown = JSON.parse(decoded)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null
    }
    const candidate = parsed as Record<string, unknown>
    const createdAt = candidate.createdAt
    const id = candidate.id
    if (
      typeof createdAt !== "string" ||
      !ISO_TIMESTAMP_REGEX.test(createdAt) ||
      Number.isNaN(Date.parse(createdAt))
    ) {
      return null
    }
    if (typeof id !== "string" || id.trim().length === 0) {
      return null
    }
    return { createdAt, id }
  } catch {
    return null
  }
}
