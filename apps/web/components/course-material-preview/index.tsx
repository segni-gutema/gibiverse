"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { RotateCcw } from "lucide-react"
import { client } from "@gibiverse/api-client"
import { Button } from "@gibiverse/ui/components/button"
import { formatBytes } from "@gibiverse/shared/utils"
import {
  courseMaterialDownloadUrl,
  type CourseMaterialPreviewType,
} from "@/app/course-materials/presentation"
import { DownloadFallback } from "./download-fallback"
import { DOCX_AUTO_PREVIEW_LIMIT_BYTES, DocxPreview } from "./docx-preview"

const PdfPreview = dynamic(
  () => import("./pdf-preview").then((mod) => mod.PdfPreview),
  {
    ssr: false,
    loading: () => (
      <p className="text-sm text-muted-foreground">Loading PDF preview…</p>
    ),
  }
)

type PreviewUrlState = {
  id: string
  url: string | null
  error: string | null
  version: number
}

export function CourseMaterialPreview({
  courseMaterialId,
  fileName,
  fileSize,
  previewType,
}: {
  courseMaterialId: string
  fileName: string
  fileSize: number
  previewType: CourseMaterialPreviewType
  title?: string
}) {
  const [state, setState] = React.useState<PreviewUrlState | null>(null)
  const [requestNonce, setRequestNonce] = React.useState(0)
  const [allowedLargeDocxId, setAllowedLargeDocxId] = React.useState<
    string | null
  >(null)
  const autoRefreshCountRef = React.useRef(0)

  const allowLargeDocx = allowedLargeDocxId === courseMaterialId
  const awaitingLargeDocxConsent =
    previewType === "docx" &&
    fileSize > DOCX_AUTO_PREVIEW_LIMIT_BYTES &&
    !allowLargeDocx

  React.useEffect(() => {
    autoRefreshCountRef.current = 0
  }, [courseMaterialId, previewType])

  React.useEffect(() => {
    if (
      (previewType !== "pdf" && previewType !== "docx") ||
      awaitingLargeDocxConsent
    ) {
      return
    }

    let cancelled = false

    async function loadPreviewUrl() {
      try {
        const res = await client.api["course-materials"][":id"][
          "preview-url"
        ].$get({
          param: { id: courseMaterialId },
        })
        if (!res.ok) {
          throw new Error(`Preview URL request failed (${res.status})`)
        }
        const data = await res.json()
        if (!cancelled) {
          setState({
            id: courseMaterialId,
            url: data.url,
            error: null,
            version: requestNonce,
          })
        }
      } catch {
        if (!cancelled) {
          setState({
            id: courseMaterialId,
            url: null,
            error: "Could not load preview URL.",
            version: requestNonce,
          })
        }
      }
    }

    void loadPreviewUrl()
    return () => {
      cancelled = true
    }
  }, [awaitingLargeDocxConsent, courseMaterialId, previewType, requestNonce])

  const handlePreviewLoadError = React.useCallback(() => {
    if (autoRefreshCountRef.current < 1) {
      autoRefreshCountRef.current += 1
      setState((prev) => ({
        id: courseMaterialId,
        url: null,
        error: null,
        version: (prev?.version ?? 0) + 1,
      }))
      setRequestNonce((n) => n + 1)
      return
    }

    setState({
      id: courseMaterialId,
      url: null,
      error: "Could not load this preview. The preview link may have expired.",
      version: requestNonce,
    })
  }, [courseMaterialId, requestNonce])

  const handleManualRetry = React.useCallback(() => {
    autoRefreshCountRef.current = 0
    setState(null)
    setRequestNonce((n) => n + 1)
  }, [])

  if (previewType === "download-only") {
    const isPptx = fileName.toLowerCase().endsWith(".pptx")
    return (
      <DownloadFallback
        courseMaterialId={courseMaterialId}
        fileName={fileName}
        fileSize={fileSize}
        message={
          isPptx
            ? "Presentations are download-only. Tip: export slides as PDF for instant inline preview."
            : "This course material type can't be previewed in the browser."
        }
      />
    )
  }

  if (awaitingLargeDocxConsent) {
    return (
      <div data-testid="docx-size-guard">
        <DownloadFallback
          courseMaterialId={courseMaterialId}
          fileName={fileName}
          fileSize={fileSize}
          message={`This DOCX file is larger than 10 MB (${formatBytes(fileSize)}) and is not previewed automatically.`}
          actions={
            <Button
              type="button"
              variant="outline"
              onClick={() => setAllowedLargeDocxId(courseMaterialId)}
            >
              Preview anyway
            </Button>
          }
        />
      </div>
    )
  }

  const current = state?.id === courseMaterialId ? state : null

  if (current?.error) {
    return (
      <DownloadFallback
        courseMaterialId={courseMaterialId}
        fileName={fileName}
        fileSize={fileSize}
        message={current.error}
        actions={
          <Button type="button" variant="outline" onClick={handleManualRetry}>
            <RotateCcw className="size-4" />
            Retry
          </Button>
        }
      />
    )
  }

  if (!current?.url) {
    return <p className="p-4 text-sm text-muted-foreground">Loading preview…</p>
  }

  const downloadUrl = courseMaterialDownloadUrl(courseMaterialId)

  if (previewType === "pdf") {
    return (
      <PdfPreview
        key={`${current.version}:${current.url}`}
        fileUrl={current.url}
        downloadUrl={downloadUrl}
        fileName={fileName}
        onLoadError={handlePreviewLoadError}
        onRetry={handleManualRetry}
      />
    )
  }

  return (
    <DocxPreview
      key={`${current.version}:${current.url}`}
      fileUrl={current.url}
      fileSize={fileSize}
      fileName={fileName}
      downloadUrl={downloadUrl}
      onLoadError={handlePreviewLoadError}
      onRetry={handleManualRetry}
      forcePreview={allowLargeDocx}
    />
  )
}
