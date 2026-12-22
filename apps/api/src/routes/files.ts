import { Hono } from "hono"
import { isLocalStorage, type StorageProvider } from "../storage/index.js"

type FileRoutesDeps = {
  storage: StorageProvider
}

function parseByteRange(
  rangeHeader: string,
  totalSize: number
): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim())
  if (!match) return null
  const [, rawStart, rawEnd] = match
  if (!rawStart && !rawEnd) return null

  if (rawStart === "") {
    const suffixLength = Number(rawEnd)
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return null
    const start = Math.max(0, totalSize - suffixLength)
    return { start, end: Math.max(0, totalSize - 1) }
  }

  const start = Number(rawStart)
  const end = rawEnd ? Number(rawEnd) : totalSize - 1
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= totalSize ||
    end < start
  ) {
    return null
  }
  return { start, end: Math.min(end, totalSize - 1) }
}

/**
 * LocalStorage HMAC-signed PUT/GET parity routes.
 * Active only when the configured StorageProvider is LocalStorage.
 */
export function createFileRoutes({ storage }: FileRoutesDeps) {
  return new Hono()
    .put("/:key", async (c) => {
      if (!isLocalStorage(storage)) {
        return c.json({ error: "Local file endpoint is not enabled" }, 404)
      }

      const key = decodeURIComponent(c.req.param("key"))
      const expiresRaw = c.req.query("expires")
      const contentType = c.req.query("contentType") ?? ""
      const contentLengthRaw = c.req.query("contentLength")
      const contentDisposition = c.req.query("disposition") ?? "attachment"
      const sig = c.req.query("sig") ?? ""

      const expiresAt = Number(expiresRaw)
      const expectedLength = Number(contentLengthRaw)
      if (
        !expiresRaw ||
        !contentLengthRaw ||
        !sig ||
        !Number.isFinite(expiresAt) ||
        !Number.isFinite(expectedLength)
      ) {
        return c.json({ error: "Invalid upload signature parameters" }, 403)
      }

      const verified = storage.verifyUploadSignature(
        {
          key,
          contentType,
          contentLength: expectedLength,
          expiresAt,
          contentDisposition,
        },
        sig
      )
      if (!verified.ok) {
        return c.json({ error: verified.reason }, 403)
      }

      const headerLengthRaw = c.req.header("content-length")
      if (
        headerLengthRaw === undefined ||
        !Number.isFinite(Number(headerLengthRaw)) ||
        Number(headerLengthRaw) !== expectedLength
      ) {
        return c.json(
          { error: "Content-Length does not match signed upload length" },
          400
        )
      }

      const buffer = Buffer.from(await c.req.arrayBuffer())
      if (buffer.byteLength !== expectedLength) {
        return c.json(
          { error: "Uploaded body size does not match signed upload length" },
          400
        )
      }

      await storage.writeObject(key, buffer, {
        contentType,
        contentDisposition,
      })

      return c.body(null, 200)
    })
    .get("/:key", async (c) => {
      if (!isLocalStorage(storage)) {
        return c.json({ error: "Local file endpoint is not enabled" }, 404)
      }

      const key = decodeURIComponent(c.req.param("key"))
      const expiresRaw = c.req.query("expires")
      const dispositionParam = c.req.query("disposition")
      const disposition: "inline" | "attachment" =
        dispositionParam === "inline" ? "inline" : "attachment"
      const fileName = c.req.query("fileName") ?? ""
      const sig = c.req.query("sig") ?? ""

      const expiresAt = Number(expiresRaw)
      if (!expiresRaw || !sig || !Number.isFinite(expiresAt)) {
        return c.json({ error: "Invalid download signature parameters" }, 403)
      }

      const verified = storage.verifyDownloadSignature(
        {
          key,
          disposition,
          fileName,
          expiresAt,
        },
        sig
      )
      if (!verified.ok) {
        return c.json({ error: verified.reason }, 403)
      }

      const obj = await storage.readObject(key)
      if (!obj) {
        return c.json({ error: "File not found" }, 404)
      }

      const headers = new Headers()
      headers.set("Content-Type", obj.contentType)
      headers.set(
        "Content-Disposition",
        storage.buildContentDisposition(disposition, fileName || key)
      )
      headers.set("X-Content-Type-Options", "nosniff")
      headers.set("Accept-Ranges", "bytes")

      const rangeHeader = c.req.header("range")
      if (rangeHeader) {
        const range = parseByteRange(rangeHeader, obj.size)
        if (!range) {
          headers.set("Content-Range", `bytes */${obj.size}`)
          return new Response(null, { status: 416, headers })
        }

        const slice = await storage.readObjectSlice(key, range.start, range.end)
        headers.set(
          "Content-Range",
          `bytes ${range.start}-${range.end}/${obj.size}`
        )
        headers.set("Content-Length", String(slice.byteLength))
        return new Response(new Uint8Array(slice), { status: 206, headers })
      }

      const fullData =
        obj.size > 0
          ? await storage.readObjectSlice(key, 0, obj.size - 1)
          : Buffer.alloc(0)
      headers.set("Content-Length", String(fullData.byteLength))
      return new Response(new Uint8Array(fullData), { status: 200, headers })
    })
}
