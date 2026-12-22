"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { client } from "@gibiverse/api-client"
import type { CourseMaterialPreviewType } from "@/app/course-materials/presentation"
import { DownloadFallback } from "./download-fallback"
import { DocxPreview } from "./docx-preview"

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

  React.useEffect(() => {
    if (previewType !== "pdf" && previewType !== "docx") {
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
          setState({ id: courseMaterialId, url: data.url, error: null })
        }
      } catch {
        if (!cancelled) {
          setState({
            id: courseMaterialId,
            url: null,
            error: "Could not load preview URL.",
          })
        }
      }
    }

    void loadPreviewUrl()
    return () => {
      cancelled = true
    }
  }, [courseMaterialId, previewType])

  if (previewType === "download-only") {
    return (
      <DownloadFallback
        courseMaterialId={courseMaterialId}
        fileName={fileName}
        fileSize={fileSize}
        message="Presentations are download-only. Tip: export slides as PDF for instant inline preview."
      />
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
      />
    )
  }

  if (!current?.url) {
    return <p className="p-4 text-sm text-muted-foreground">Loading preview…</p>
  }

  if (previewType === "pdf") {
    return <PdfPreview fileUrl={current.url} />
  }

  return <DocxPreview fileUrl={current.url} />
}
