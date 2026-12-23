import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, Download } from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import { CourseMaterialPreview } from "@/components/course-material-preview"
import { CourseMaterialActions } from "@/components/course-material-actions"
import { getServerClient } from "@/lib/server-api-client"
import { formatAcademicPeriod } from "@gibiverse/shared/utils"
import { formatRelativeUploadDate } from "@/lib/formatters"
import { resolvePreviewType, courseMaterialDownloadUrl } from "../presentation"
import { formatBytes } from "@gibiverse/shared/utils"

export const dynamic = "force-dynamic"

type CourseMaterialPageProps = {
  params: Promise<{ id: string }>
}

function formatUploadDate(createdAt: string): string {
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(createdAt))
}

export default async function CourseMaterialDetailPage({
  params,
}: CourseMaterialPageProps) {
  const { id } = await params
  const client = await getServerClient()
  const res = await client.api["course-materials"][":id"]
    .$get({
      param: { id },
    })
    .catch(() => null)

  if (!res || !res.ok) notFound()
  const courseMaterial = await res.json()

  const previewType = resolvePreviewType(
    courseMaterial.fileName,
    courseMaterial.mimeType
  )
  const fileExt =
    courseMaterial.fileName.split(".").pop()?.toUpperCase() ?? "FILE"

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Top back navigation */}
      <div className="mb-6">
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href="/course-materials" />}
          className="gap-2 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to course materials
        </Button>
      </div>

      {/* Uncarded Header Section */}
      <div className="mb-8 flex flex-col gap-3">
        {/* Row 1: Title on left, Download button to far right */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:max-w-2xl sm:text-3xl">
            {courseMaterial.title}
          </h1>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <Button
              size="lg"
              className="shrink-0 bg-emerald-600 font-medium text-white shadow-sm hover:bg-emerald-700"
              nativeButton={false}
              render={
                <a
                  href={courseMaterialDownloadUrl(courseMaterial.id)}
                  download={courseMaterial.fileName}
                />
              }
              data-testid="download-button"
            >
              <Download className="mr-2 size-4" />
              Download
              <span className="ml-2.5 rounded bg-emerald-700/80 px-2 py-0.5 font-mono text-xs font-normal tracking-wide">
                {fileExt} · {formatBytes(courseMaterial.fileSize)}
              </span>
            </Button>
            <CourseMaterialActions courseMaterial={courseMaterial} />
          </div>
        </div>

        {/* Row 2: University, Department, Course, Academic Year in middle */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground sm:text-sm">
          <span>{courseMaterial.universityName}</span>
          <span className="text-muted-foreground/40">·</span>
          <span>{courseMaterial.departmentName}</span>
          <span className="text-muted-foreground/40">·</span>
          <span>
            {courseMaterial.courseCode} ({courseMaterial.courseName})
          </span>
          <span className="text-muted-foreground/40">·</span>
          <span>{formatAcademicPeriod(courseMaterial.academicPeriod)}</span>
        </div>

        {/* Row 3: Uploader name, upload time at bottom */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span>Uploaded by {courseMaterial.studentName}</span>
          <span className="text-muted-foreground/40">·</span>
          <span>
            {formatUploadDate(courseMaterial.createdAt)} (
            {formatRelativeUploadDate(courseMaterial.createdAt)})
          </span>
          {courseMaterial.editedAt ? (
            <>
              <span className="text-muted-foreground/40">·</span>
              <span data-testid="edited-indicator">
                Edited {formatUploadDate(courseMaterial.editedAt)}
              </span>
            </>
          ) : null}
        </div>
      </div>

      {/* Document Preview Section */}
      <section
        aria-labelledby="preview-heading"
        className="flex flex-col gap-4"
      >
        <div className="rounded-xl border bg-card p-2 shadow-sm sm:p-4">
          <CourseMaterialPreview
            courseMaterialId={courseMaterial.id}
            fileName={courseMaterial.fileName}
            fileSize={courseMaterial.fileSize}
            previewType={previewType}
            title={courseMaterial.title}
          />
        </div>
      </section>
    </div>
  )
}
