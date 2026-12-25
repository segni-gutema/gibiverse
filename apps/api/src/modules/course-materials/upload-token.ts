import { createHmac, timingSafeEqual } from "node:crypto"

export type UploadTokenPayload = {
  studentId: string
  pendingKey: string
  fileName: string
  mimeType: string
  fileSize: number
  expiresAt: number
}

export type VerifyUploadTokenResult =
  { ok: true; payload: UploadTokenPayload } | { ok: false; error: string }

function computeSignature(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url")
}

export function signUploadToken(
  payload: UploadTokenPayload,
  secret: string
): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  )
  const signature = computeSignature(secret, body)
  return `${body}.${signature}`
}

export function verifyUploadToken(
  token: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): VerifyUploadTokenResult {
  const parts = token.split(".")
  if (parts.length !== 2) {
    return { ok: false, error: "Invalid upload token format" }
  }
  const [body, signature] = parts
  if (!body || !signature) {
    return { ok: false, error: "Invalid upload token format" }
  }

  const expectedSig = computeSignature(secret, body)
  const expectedBuf = Buffer.from(expectedSig, "utf8")
  const actualBuf = Buffer.from(signature, "utf8")
  if (
    expectedBuf.byteLength !== actualBuf.byteLength ||
    !timingSafeEqual(expectedBuf, actualBuf)
  ) {
    return { ok: false, error: "Invalid upload token signature" }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"))
  } catch {
    return { ok: false, error: "Invalid upload token payload" }
  }

  if (!parsed || typeof parsed !== "object") {
    return { ok: false, error: "Invalid upload token payload" }
  }

  const record = parsed as Record<string, unknown>
  if (
    typeof record.studentId !== "string" ||
    typeof record.pendingKey !== "string" ||
    typeof record.fileName !== "string" ||
    typeof record.mimeType !== "string" ||
    typeof record.fileSize !== "number" ||
    typeof record.expiresAt !== "number"
  ) {
    return { ok: false, error: "Invalid upload token payload" }
  }

  if (record.expiresAt < nowSeconds) {
    return { ok: false, error: "Upload token expired" }
  }

  return {
    ok: true,
    payload: {
      studentId: record.studentId,
      pendingKey: record.pendingKey,
      fileName: record.fileName,
      mimeType: record.mimeType,
      fileSize: record.fileSize,
      expiresAt: record.expiresAt,
    },
  }
}
