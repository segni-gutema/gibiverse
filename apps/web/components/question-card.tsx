"use client"

import Link from "next/link"
import { ImageIcon, MessageCircle } from "lucide-react"
import { cn } from "@gibiverse/ui/lib/utils"
import { Badge } from "@gibiverse/ui/components/badge"
import { formatRelativeUploadDate } from "@/lib/formatters"
import { stripMarkdown } from "@/lib/markdown"

export interface QuestionCardItem {
  id: string
  title: string
  body?: string | null
  authorName?: string | null
  studentName?: string | null
  author?: { name?: string | null } | null
  universityName?: string | null
  courseId?: string
  courseCode?: string | null
  course?: {
    id?: string
    code: string
    name?: string
  } | null
  answerCount: number
  attachmentCount?: number
  createdAt: string | Date
}

export function QuestionCard({
  question,
  universityName: universityNameProp,
  testId,
}: {
  question: QuestionCardItem
  universityName?: string | null
  testId?: string
}) {
  const universityName = universityNameProp ?? question.universityName ?? null
  const courseCode = question.course?.code ?? question.courseCode ?? ""
  const authorName =
    question.author?.name ??
    question.authorName ??
    question.studentName ??
    "Anonymous"
  const createdAtStr =
    typeof question.createdAt === "string"
      ? question.createdAt
      : question.createdAt.toISOString()
  const attachmentCount = question.attachmentCount ?? 0

  return (
    <article
      className="group flex gap-4 rounded-xl border border-border bg-card p-5 shadow-xs transition-all hover:border-foreground/20 hover:shadow-md"
      data-testid={testId ?? `question-card-${question.id}`}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            {universityName ? (
              <>
                <span className="truncate font-medium text-foreground/80">
                  {universityName}
                </span>
                <span aria-hidden="true" className="text-muted-foreground/50">
                  ·
                </span>
              </>
            ) : null}
            {courseCode ? (
              <Badge variant="secondary" className="font-mono text-[11px]">
                {courseCode}
              </Badge>
            ) : null}
          </div>

          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
              question.answerCount > 0
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
                : "bg-muted text-muted-foreground"
            )}
          >
            <MessageCircle className="size-3.5" aria-hidden="true" />
            <span>
              {question.answerCount}{" "}
              {question.answerCount === 1 ? "answer" : "answers"}
            </span>
          </span>
        </div>

        <h3 className="text-base font-semibold text-foreground transition-colors group-hover:text-primary">
          <Link href={`/questions/${question.id}`} className="hover:underline">
            {stripMarkdown(question.title)}
          </Link>
        </h3>

        {question.body ? (
          <p className="line-clamp-2 text-sm text-muted-foreground">
            {stripMarkdown(question.body)}
          </p>
        ) : null}

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/50 pt-2 text-xs text-muted-foreground">
          <span className="min-w-0 truncate">Asked by {authorName}</span>
          <div className="flex shrink-0 items-center gap-1.5">
            {attachmentCount > 0 ? (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                data-testid={`question-card-attachment-count-${question.id}`}
                aria-label={`${attachmentCount} ${
                  attachmentCount === 1 ? "image" : "images"
                }`}
              >
                <ImageIcon className="size-3" aria-hidden="true" />
                <span>{attachmentCount}</span>
              </span>
            ) : null}
            <time dateTime={createdAtStr}>
              {formatRelativeUploadDate(createdAtStr)}
            </time>
          </div>
        </div>
      </div>
    </article>
  )
}
