"use client"

import * as React from "react"
import { Document, Page, pdfjs } from "react-pdf"
import {
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import { Input } from "@gibiverse/ui/components/input"

import "react-pdf/dist/Page/AnnotationLayer.css"
import "react-pdf/dist/Page/TextLayer.css"

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString()

// pdfjs-dist v6 removed eval support (isEvalSupported) entirely; explicitly disable XFA forms.
const PDF_DOCUMENT_OPTIONS: NonNullable<
  React.ComponentProps<typeof Document>["options"]
> = {
  enableXfa: false,
}

const ZOOM_MIN = 0.5
const ZOOM_MAX = 3
const ZOOM_STEP = 0.25

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tagName = target.tagName
  return (
    tagName === "INPUT" ||
    tagName === "TEXTAREA" ||
    tagName === "SELECT" ||
    target.isContentEditable
  )
}

export function PdfPreview({
  fileUrl,
  downloadUrl,
  fileName,
  onLoadError,
  onRetry,
}: {
  fileUrl: string
  downloadUrl?: string
  fileName?: string
  onLoadError?: () => void
  onRetry?: () => void
}) {
  const containerRef = React.useRef<HTMLDivElement>(null)
  const [numPages, setNumPages] = React.useState(0)
  const [pageNumber, setPageNumber] = React.useState(1)
  const [pageInput, setPageInput] = React.useState("1")
  const [containerWidth, setContainerWidth] = React.useState(720)
  const [zoom, setZoom] = React.useState(1)
  const [error, setError] = React.useState<string | null>(null)
  const [reloadAttempt, setReloadAttempt] = React.useState(0)

  const goToPage = React.useCallback(
    (nextPage: number) => {
      if (numPages <= 0) return
      const clamped = Math.min(numPages, Math.max(1, nextPage))
      setPageNumber(clamped)
      setPageInput(String(clamped))
    },
    [numPages]
  )

  const commitPageInput = React.useCallback(() => {
    const parsed = Number.parseInt(pageInput.trim(), 10)
    if (Number.isNaN(parsed)) {
      setPageInput(String(pageNumber))
      return
    }
    goToPage(parsed)
  }, [goToPage, pageInput, pageNumber])

  React.useEffect(() => {
    const node = containerRef.current
    if (!node) return

    const updateWidth = () => {
      const next = Math.max(280, Math.floor(node.clientWidth - 32))
      setContainerWidth(next)
    }

    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  React.useEffect(() => {
    if (numPages <= 1 || error) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
        return
      }
      if (isEditableTarget(event.target)) return

      if (event.key === "ArrowLeft") {
        event.preventDefault()
        goToPage(pageNumber - 1)
      } else if (event.key === "ArrowRight") {
        event.preventDefault()
        goToPage(pageNumber + 1)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [error, goToPage, numPages, pageNumber])

  const handleRetry = () => {
    setError(null)
    setReloadAttempt((n) => n + 1)
    onRetry?.()
  }

  const renderedWidth = Math.round(containerWidth * zoom)
  const zoomPercent = Math.round(zoom * 100)

  return (
    <div
      ref={containerRef}
      className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3 sm:p-4"
      data-testid="preview-pdf"
    >
      {error ? (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="text-sm text-destructive">{error}</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRetry}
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
      ) : (
        <>
          {numPages > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Zoom out"
                  disabled={zoom <= ZOOM_MIN}
                  onClick={() =>
                    setZoom((z) =>
                      Math.max(ZOOM_MIN, Number((z - ZOOM_STEP).toFixed(2)))
                    )
                  }
                >
                  <ZoomOut className="size-4" />
                </Button>
                <span
                  className="min-w-12 text-center font-mono text-xs text-muted-foreground tabular-nums"
                  data-testid="pdf-zoom-level"
                >
                  {zoomPercent}%
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Zoom in"
                  disabled={zoom >= ZOOM_MAX}
                  onClick={() =>
                    setZoom((z) =>
                      Math.min(ZOOM_MAX, Number((z + ZOOM_STEP).toFixed(2)))
                    )
                  }
                >
                  <ZoomIn className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setZoom(1)}
                  disabled={zoom === 1}
                >
                  Fit width
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pageNumber <= 1}
                  onClick={() => goToPage(pageNumber - 1)}
                >
                  <ChevronLeft className="size-4" />
                  Previous
                </Button>
                <form
                  className="flex items-center gap-1.5 text-sm text-muted-foreground"
                  onSubmit={(event) => {
                    event.preventDefault()
                    commitPageInput()
                  }}
                >
                  <span>Page</span>
                  <Input
                    type="text"
                    inputMode="numeric"
                    aria-label="Page number"
                    value={pageInput}
                    onChange={(event) => setPageInput(event.target.value)}
                    onBlur={commitPageInput}
                    className="h-8 w-12 px-1.5 text-center font-mono text-xs text-foreground tabular-nums"
                  />
                  <span>of {numPages}</span>
                  <span className="sr-only">
                    Page {pageNumber} of {numPages}
                  </span>
                </form>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pageNumber >= numPages}
                  onClick={() => goToPage(pageNumber + 1)}
                >
                  Next
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          ) : null}

          <div
            className="w-full overflow-x-auto overflow-y-auto"
            data-testid="pdf-scroll-container"
          >
            <div className="mx-auto w-fit">
              <Document
                key={`${fileUrl}:${reloadAttempt}`}
                file={fileUrl}
                options={PDF_DOCUMENT_OPTIONS}
                externalLinkTarget="_blank"
                externalLinkRel="noopener noreferrer"
                loading={
                  <p className="py-6 text-sm text-muted-foreground">
                    Loading PDF…
                  </p>
                }
                onLoadSuccess={({ numPages: next }) => {
                  setNumPages(next)
                  setPageNumber(1)
                  setPageInput("1")
                  setError(null)
                }}
                onLoadError={() => {
                  if (onLoadError) {
                    onLoadError()
                    return
                  }
                  setError("Could not load this PDF preview.")
                }}
                suspense={false}
              >
                <Page
                  pageNumber={pageNumber}
                  width={renderedWidth}
                  loading={
                    <p className="py-6 text-sm text-muted-foreground">
                      Rendering page…
                    </p>
                  }
                />
              </Document>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
