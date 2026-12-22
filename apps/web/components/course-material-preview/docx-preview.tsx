"use client"

import * as React from "react"
import DOMPurify from "dompurify"
import mammoth from "mammoth"
import { Download, RotateCcw } from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import { formatBytes } from "@gibiverse/shared/utils"
import { DownloadFallback } from "./download-fallback"

export const DOCX_AUTO_PREVIEW_LIMIT_BYTES = 10 * 1024 * 1024

const ALLOWED_TAGS = [
  "p",
  "br",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "blockquote",
  "pre",
  "code",
  "em",
  "strong",
  "b",
  "i",
  "u",
  "s",
  "del",
  "sub",
  "sup",
  "a",
  "img",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "caption",
  "colgroup",
  "col",
  "hr",
  "span",
  "div",
]

const FORBID_TAGS = [
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "svg",
  "math",
]

const ALLOWED_ATTR = [
  "href",
  "src",
  "alt",
  "title",
  "colspan",
  "rowspan",
  "target",
  "rel",
  "width",
  "height",
]

const SAFE_LINK_URI = /^(?:https?:|mailto:)/i
const SAFE_IMAGE_URI =
  /^(?:https?:\/\/|data:image\/(?:png|jpeg|webp)(?:;base64)?,)/i
const ALLOWED_URI_REGEXP =
  /^(?:https?:|mailto:|data:image\/(?:png|jpeg|webp)(?:;base64)?,)/i

export function sanitizeDocxHtml(rawHtml: string): string {
  const hook = (node: Element) => {
    if (node.tagName === "A") {
      const href = node.getAttribute("href")?.trim() ?? ""
      if (!SAFE_LINK_URI.test(href)) {
        node.removeAttribute("href")
        node.removeAttribute("target")
        node.removeAttribute("rel")
      } else {
        node.setAttribute("target", "_blank")
        node.setAttribute("rel", "noopener noreferrer")
      }
    }
    if (node.tagName === "IMG") {
      const src = node.getAttribute("src")?.trim() ?? ""
      if (!SAFE_IMAGE_URI.test(src)) {
        node.removeAttribute("src")
      }
    }
  }

  DOMPurify.addHook("afterSanitizeAttributes", hook)
  try {
    return DOMPurify.sanitize(rawHtml, {
      ALLOWED_TAGS,
      FORBID_TAGS,
      ALLOWED_ATTR,
      FORBID_ATTR: ["style"],
      ALLOW_DATA_ATTR: false,
      ALLOWED_URI_REGEXP,
    })
  } finally {
    DOMPurify.removeHook("afterSanitizeAttributes")
  }
}

export function DocxPreview({
  fileUrl,
  fileSize,
  fileName,
  downloadUrl,
  onLoadError,
  onRetry,
  forcePreview = false,
}: {
  fileUrl: string
  fileSize?: number
  fileName?: string
  downloadUrl?: string
  onLoadError?: () => void
  onRetry?: () => void
  forcePreview?: boolean
}) {
  const [html, setHtml] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [previewAnyway, setPreviewAnyway] = React.useState(forcePreview)
  const [reloadAttempt, setReloadAttempt] = React.useState(0)

  const exceedsLimit =
    fileSize !== undefined &&
    fileSize > DOCX_AUTO_PREVIEW_LIMIT_BYTES &&
    !previewAnyway

  React.useEffect(() => {
    if (exceedsLimit) return

    const controller = new AbortController()

    async function load() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(fileUrl, { signal: controller.signal })
        if (!res.ok) {
          throw new Error(`Preview fetch failed: ${res.status}`)
        }
        const arrayBuffer = await res.arrayBuffer()
        if (controller.signal.aborted) return
        const result = await mammoth.convertToHtml({ arrayBuffer })
        if (controller.signal.aborted) return
        setHtml(sanitizeDocxHtml(result.value))
      } catch {
        if (controller.signal.aborted) return
        if (onLoadError) {
          onLoadError()
          return
        }
        setError("Could not load this DOCX preview.")
        setHtml(null)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void load()
    return () => {
      controller.abort()
    }
  }, [exceedsLimit, fileUrl, onLoadError, reloadAttempt])

  if (exceedsLimit) {
    return (
      <div data-testid="docx-size-guard">
        <DownloadFallback
          downloadUrl={downloadUrl}
          fileName={fileName ?? "Word document"}
          fileSize={fileSize}
          message={`This DOCX file is larger than 10 MB (${formatBytes(fileSize)}) and is not previewed automatically.`}
          actions={
            <Button
              type="button"
              variant="outline"
              onClick={() => setPreviewAnyway(true)}
            >
              Preview anyway
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div
      className="rounded-lg border border-border bg-background p-6"
      data-testid="preview-docx"
    >
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading preview…</p>
      ) : null}
      {error ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <p className="text-sm text-destructive">{error}</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setError(null)
                setReloadAttempt((n) => n + 1)
                onRetry?.()
              }}
            >
              <RotateCcw className="size-3.5" />
              Retry
            </Button>
            {downloadUrl ? (
              <Button
                size="sm"
                nativeButton={false}
                render={<a href={downloadUrl} download={fileName} />}
              >
                <Download className="size-3.5" />
                Download
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
      {html ? (
        <div
          className="space-y-3 text-sm leading-relaxed text-foreground [&_a]:text-primary [&_a]:underline [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:text-lg [&_h3]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ol]:list-decimal [&_p]:mb-2 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-border [&_th]:px-2 [&_th]:py-1 [&_ul]:list-disc"
          // Sanitized with strict DOMPurify allowlist above
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : null}
    </div>
  )
}
