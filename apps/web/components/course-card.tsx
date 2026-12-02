"use client"

import Link from "next/link"
import { FileText, MessageSquare, ArrowRight } from "lucide-react"
import { cn } from "@gibiverse/ui/lib/utils"
import { Badge } from "@gibiverse/ui/components/badge"
import {
  formatMaterialsCount,
  formatQuestionsCount,
} from "@/app/courses/presentation"

export interface CourseCardItem {
  id: string
  code: string
  name: string
  universityId?: string
  universityName?: string | null
  departmentId?: string
  departmentName?: string | null
  materialsCount: number
  questionsCount: number
}

export function CourseCard({
  course,
  testId,
}: {
  course: CourseCardItem
  testId?: string
}) {
  const materialsMeta = formatMaterialsCount(course.materialsCount)
  const questionsMeta = formatQuestionsCount(course.questionsCount)

  return (
    <Link
      href={`/courses/${course.id}`}
      data-testid={testId ?? `course-card-${course.code}`}
      className="group relative flex cursor-pointer flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md"
    >
      <div>
        {/* University & Department Badges */}
        <div className="flex flex-wrap items-center gap-1.5 pb-3">
          {course.universityName ? (
            <Badge
              variant="secondary"
              className="max-w-[170px] truncate text-[11px] font-normal"
            >
              {course.universityName}
            </Badge>
          ) : null}
          {course.departmentName ? (
            <Badge
              variant="outline"
              className="max-w-[150px] truncate text-[11px] font-normal text-muted-foreground"
            >
              {course.departmentName}
            </Badge>
          ) : null}
        </div>

        {/* Course Code & Name */}
        <div className="space-y-1">
          <h3 className="font-mono text-lg font-bold text-foreground transition-colors group-hover:text-primary">
            {course.code}
          </h3>
          <p className="line-clamp-2 text-sm font-medium text-foreground/90">
            {course.name}
          </p>
        </div>
      </div>

      {/* Stats & Activity Counters */}
      <div className="mt-5 border-t border-border/60 pt-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Course Materials Counter */}
            <span
              data-testid="materials-counter"
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium",
                materialsMeta.isZero
                  ? "bg-muted text-muted-foreground"
                  : "border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400"
              )}
            >
              <FileText className="size-3" />
              <span>{materialsMeta.label}</span>
            </span>

            {/* Q&A Counter */}
            <span
              data-testid="qa-counter"
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium",
                questionsMeta.isZero
                  ? "bg-muted text-muted-foreground"
                  : "border border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-400"
              )}
            >
              <MessageSquare className="size-3" />
              <span>{questionsMeta.label}</span>
            </span>
          </div>

          <span className="flex items-center text-xs font-semibold text-primary transition-transform group-hover:translate-x-0.5">
            View
            <ArrowRight className="ml-1 size-3.5" />
          </span>
        </div>
      </div>
    </Link>
  )
}
