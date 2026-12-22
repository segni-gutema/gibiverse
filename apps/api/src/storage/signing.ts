import { createHmac, timingSafeEqual } from "node:crypto"
import path from "node:path"

export function assertSafeStorageKey(key: string): void {
  if (!key || key.includes("\0") || path.isAbsolute(key)) {
    throw new Error("Invalid storage key")
  }
  const normalized = path.posix.normalize(key)
  if (
    normalized.startsWith("..") ||
    normalized.includes("/..") ||
    normalized === "."
  ) {
    throw new Error("Invalid storage key")
  }
}

export function sanitizeFileName(fileName: string): string {
  const base = fileName.replace(/[/\\]/g, "_")
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_")
  return cleaned.length > 0 ? cleaned : "file"
}

export function formatContentDisposition(
  disposition: "inline" | "attachment",
  fileName: string
): string {
  const escaped = fileName
    .replace(/[\r\n]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
  return `${disposition}; filename="${escaped}"`
}

export function signHmacHex(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex")
}

export function verifyHmacHex(
  secret: string,
  payload: string,
  signature: string
): boolean {
  const expected = signHmacHex(secret, payload)
  const expectedBuf = Buffer.from(expected, "utf8")
  const actualBuf = Buffer.from(signature, "utf8")
  if (expectedBuf.byteLength !== actualBuf.byteLength) {
    return false
  }
  return timingSafeEqual(expectedBuf, actualBuf)
}
