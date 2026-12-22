import type * as React from "react"
import { FileWarning } from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import { formatBytes } from "@gibiverse/shared/utils"
import { courseMaterialDownloadUrl } from "@/app/course-materials/presentation"

export function DownloadFallback({
  courseMaterialId,
  downloadUrl,
  fileName,
  fileSize,
  message = "This course material type can't be previewed in the browser",
  actions,
}: {
  courseMaterialId?: string
  downloadUrl?: string
  fileName: string
  fileSize?: number
  message?: string
  actions?: React.ReactNode
}) {
  const href =
    downloadUrl ??
    (courseMaterialId ? courseMaterialDownloadUrl(courseMaterialId) : null)

  return (
    <div
      className="flex flex-col items-center gap-4 rounded-lg border border-dashed border-border bg-muted/30 px-6 py-12 text-center"
      data-testid="preview-fallback"
    >
      <div className="flex size-12 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <FileWarning className="size-6" />
      </div>
      <div className="flex max-w-md flex-col gap-1">
        <p className="text-base font-medium text-foreground">{fileName}</p>
        <p className="text-sm text-muted-foreground">
          {message}
          {fileSize !== undefined ? (
            <>
              <span aria-hidden="true"> · </span>
              {formatBytes(fileSize)}
            </>
          ) : null}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {actions}
        {href ? (
          <Button
            nativeButton={false}
            render={<a href={href} download={fileName} />}
          >
            Download
          </Button>
        ) : null}
      </div>
    </div>
  )
}
