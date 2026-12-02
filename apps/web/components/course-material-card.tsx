"use client"

import Link from "next/link"
import { Badge } from "@gibiverse/ui/components/badge"
import {
  courseMaterialTypePillLabels,
  type CourseMaterialType,
} from "@gibiverse/shared/types"
import { formatRelativeUploadDate } from "@/lib/formatters"
import { CourseMaterialTypeIcon } from "@/components/course-material-type-icon"

export interface CourseMaterialCardItem {
  id: string
  title: string
  courseMaterialType?: string | null
  universityName?: string | null
  courseCode?: string | null
  course?: {
    id?: string
    code: string
    name?: string
  } | null
  createdAt: string | Date
}

export function CourseMaterialCard({
  material,
  testId,
}: {
  material: CourseMaterialCardItem
  testId?: string
}) {
  const courseCode = material.course?.code ?? material.courseCode ?? ""
  const materialType = material.courseMaterialType ?? "other"
  const pillLabel =
    courseMaterialTypePillLabels[materialType as CourseMaterialType] ??
    materialType
  const createdAtStr =
    typeof material.createdAt === "string"
      ? material.createdAt
      : material.createdAt.toISOString()

  return (
    <Link
      href={`/course-materials/${material.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-background transition-all hover:border-foreground/20 hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      data-testid={testId ?? `course-material-card-${material.id}`}
    >
      {/* Icon */}
      <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-muted/50">
        <div className="flex h-full w-full items-center justify-center transition-transform duration-300 group-hover:scale-105">
          <CourseMaterialTypeIcon courseMaterialType={materialType} />
        </div>
      </div>

      {/* Content: Title, University + Course Code, Type (left) + Date (right) */}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="line-clamp-2 text-base font-semibold text-foreground transition-colors group-hover:text-primary">
          {material.title}
        </h3>

        <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          {material.universityName ? (
            <>
              <span className="truncate font-medium text-foreground/80">
                {material.universityName}
              </span>
              <span aria-hidden="true" className="text-muted-foreground/50">
                ·
              </span>
            </>
          ) : null}
          {courseCode ? (
            <Badge
              variant="secondary"
              className="shrink-0 font-mono text-[11px]"
            >
              {courseCode}
            </Badge>
          ) : null}
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-border/50 pt-2 text-xs text-muted-foreground">
          <Badge variant="outline" className="text-xs">
            {pillLabel}
          </Badge>
          <time dateTime={createdAtStr} className="shrink-0">
            {formatRelativeUploadDate(createdAtStr)}
          </time>
        </div>
      </div>
    </Link>
  )
}
