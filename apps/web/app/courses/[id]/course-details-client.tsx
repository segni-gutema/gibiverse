"use client"

import * as React from "react"
import Link from "next/link"
import {
  ArrowLeft,
  BookOpen,
  Download,
  Eye,
  FileText,
  ImageIcon,
  MessageSquare,
  MessageSquarePlus,
  Upload,
} from "lucide-react"
import { Badge } from "@gibiverse/ui/components/badge"
import { Button } from "@gibiverse/ui/components/button"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gibiverse/ui/components/toggle-group"
import { cn } from "@gibiverse/ui/lib/utils"
import { courseMaterialDownloadUrl, client } from "@gibiverse/api-client"
import {
  courseMaterialTypeOptions,
  courseMaterialTypePillLabels,
  type CourseDetailsData,
  type CourseMaterialSummary,
  type CourseMaterialType,
  type KeysetPage,
  type QuestionSummary,
  type University,
} from "@gibiverse/shared/types"
import { ACTIVE_TOGGLE_CLASSES } from "@/lib/toggle-styles"
import { stripMarkdown } from "@/lib/markdown"
import { UploadCourseMaterialButton } from "@/components/upload-course-material-button"
import { AskQuestionButton } from "@/components/ask-question-button"
import {
  formatAcademicPeriod,
  formatRelativeUploadDate,
} from "@/app/course-materials/presentation"
import {
  formatMaterialsCount,
  formatQuestionsCount,
  getCourseDetailsEmptyState,
} from "../presentation"

const MATERIALS_PAGE_SIZE = 18
const QUESTIONS_PAGE_SIZE = 20
const ALL_TYPES_KEY = "__all_types__"

type HubTab = "materials" | "qa"

export function CourseDetailsClient({
  course,
  universities,
  initialTab = "materials",
  initialMaterials = null,
  initialQuestions = null,
}: {
  course: CourseDetailsData
  universities: University[]
  initialTab?: HubTab
  initialMaterials?: KeysetPage<CourseMaterialSummary> | null
  initialQuestions?: KeysetPage<QuestionSummary> | null
}) {
  const [activeTab, setActiveTab] = React.useState<HubTab>(initialTab)
  const [selectedType, setSelectedType] =
    React.useState<CourseMaterialType | null>(null)

  const materialsMeta = formatMaterialsCount(course.materialsCount)
  const questionsMeta = formatQuestionsCount(course.questionsCount)

  // --- Paginated Course Materials tab (keyset, reset on type change) ---
  const [materialItems, setMaterialItems] = React.useState<
    CourseMaterialSummary[]
  >(initialMaterials?.items ?? [])
  const [materialsCursor, setMaterialsCursor] = React.useState<string | null>(
    initialMaterials?.nextCursor ?? null
  )
  const [materialsHasMore, setMaterialsHasMore] = React.useState(
    initialMaterials?.hasMore ?? false
  )
  const [materialsLoaded, setMaterialsLoaded] = React.useState(
    initialMaterials !== null
  )
  const [materialsLoading, setMaterialsLoading] = React.useState(false)
  const [materialsLoadingMore, setMaterialsLoadingMore] = React.useState(false)
  const [materialsError, setMaterialsError] = React.useState<string | null>(
    null
  )
  const materialsRequestRef = React.useRef<AbortController | null>(null)
  const latestTypeRef = React.useRef<CourseMaterialType | null>(null)

  const loadMaterials = React.useCallback(
    async (
      materialType: CourseMaterialType | null,
      cursor: string | null,
      append: boolean
    ) => {
      materialsRequestRef.current?.abort()
      const controller = new AbortController()
      materialsRequestRef.current = controller
      latestTypeRef.current = materialType
      if (append) {
        setMaterialsLoadingMore(true)
      } else {
        setMaterialsLoading(true)
      }
      setMaterialsError(null)
      try {
        const res = await client.api["course-materials"].$get(
          {
            query: {
              courseId: course.id,
              courseMaterialType: materialType || undefined,
              sort: "newest",
              limit: String(MATERIALS_PAGE_SIZE),
              cursor: cursor || undefined,
            },
          },
          { init: { signal: controller.signal } }
        )
        if (!res.ok) {
          throw new Error("Could not load course materials. Please try again.")
        }
        const data = await res.json()
        if (controller.signal.aborted) return
        if (!data || !Array.isArray(data.items)) {
          throw new Error("Could not load course materials. Please try again.")
        }
        setMaterialItems((prev) => {
          if (!append) return data.items
          const seen = new Set(prev.map((item) => item.id))
          return [...prev, ...data.items.filter((item) => !seen.has(item.id))]
        })
        setMaterialsCursor(data.nextCursor ?? null)
        setMaterialsHasMore(Boolean(data.hasMore))
        setMaterialsLoaded(true)
      } catch (err) {
        if (controller.signal.aborted) return
        if (err instanceof DOMException && err.name === "AbortError") return
        setMaterialsError(
          err instanceof Error
            ? err.message
            : "Could not load course materials. Please try again."
        )
        if (!append) {
          setMaterialItems([])
          setMaterialsCursor(null)
          setMaterialsHasMore(false)
          setMaterialsLoaded(true)
        }
      } finally {
        if (!controller.signal.aborted) {
          setMaterialsLoading(false)
          setMaterialsLoadingMore(false)
        }
      }
    },
    [course.id]
  )

  // Ensure active tab has page 1 loaded if SSR preload wasn't supplied/failed.
  React.useEffect(() => {
    if (activeTab !== "materials" || materialsLoaded || materialsLoading) {
      return
    }
    const timeout = window.setTimeout(() => {
      void loadMaterials(selectedType, null, false)
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [
    activeTab,
    materialsLoaded,
    materialsLoading,
    loadMaterials,
    selectedType,
  ])

  // --- Paginated Questions tab (keyset) ---
  const [questionItems, setQuestionItems] = React.useState<QuestionSummary[]>(
    initialQuestions?.items ?? []
  )
  const [questionsCursor, setQuestionsCursor] = React.useState<string | null>(
    initialQuestions?.nextCursor ?? null
  )
  const [questionsHasMore, setQuestionsHasMore] = React.useState(
    initialQuestions?.hasMore ?? false
  )
  const [questionsLoaded, setQuestionsLoaded] = React.useState(
    initialQuestions !== null
  )
  const [questionsLoading, setQuestionsLoading] = React.useState(false)
  const [questionsLoadingMore, setQuestionsLoadingMore] = React.useState(false)
  const [questionsError, setQuestionsError] = React.useState<string | null>(
    null
  )
  const questionsRequestRef = React.useRef<AbortController | null>(null)

  const loadQuestions = React.useCallback(
    async (cursor: string | null, append: boolean) => {
      questionsRequestRef.current?.abort()
      const controller = new AbortController()
      questionsRequestRef.current = controller
      if (append) {
        setQuestionsLoadingMore(true)
      } else {
        setQuestionsLoading(true)
      }
      setQuestionsError(null)
      try {
        const res = await client.api.questions.$get(
          {
            query: {
              courseId: course.id,
              sort: "newest",
              limit: String(QUESTIONS_PAGE_SIZE),
              cursor: cursor || undefined,
            },
          },
          { init: { signal: controller.signal } }
        )
        if (!res.ok) {
          throw new Error("Could not load questions. Please try again.")
        }
        const data = await res.json()
        if (controller.signal.aborted) return
        if (!data || !Array.isArray(data.items)) {
          throw new Error("Could not load questions. Please try again.")
        }
        setQuestionItems((prev) => {
          if (!append) return data.items
          const seen = new Set(prev.map((item) => item.id))
          return [...prev, ...data.items.filter((item) => !seen.has(item.id))]
        })
        setQuestionsCursor(data.nextCursor ?? null)
        setQuestionsHasMore(Boolean(data.hasMore))
        setQuestionsLoaded(true)
      } catch (err) {
        if (controller.signal.aborted) return
        if (err instanceof DOMException && err.name === "AbortError") return
        setQuestionsError(
          err instanceof Error
            ? err.message
            : "Could not load questions. Please try again."
        )
        if (!append) {
          setQuestionItems([])
          setQuestionsCursor(null)
          setQuestionsHasMore(false)
          setQuestionsLoaded(true)
        }
      } finally {
        if (!controller.signal.aborted) {
          setQuestionsLoading(false)
          setQuestionsLoadingMore(false)
        }
      }
    },
    [course.id]
  )

  React.useEffect(() => {
    if (activeTab !== "qa" || questionsLoaded || questionsLoading) {
      return
    }
    const timeout = window.setTimeout(() => {
      void loadQuestions(null, false)
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [activeTab, questionsLoaded, questionsLoading, loadQuestions])

  React.useEffect(() => {
    return () => {
      materialsRequestRef.current?.abort()
      questionsRequestRef.current?.abort()
    }
  }, [])

  function handleTypeChange(nextValue: string) {
    const nextType =
      nextValue === ALL_TYPES_KEY
        ? null
        : (courseMaterialTypeOptions.find(
            (option) => option.value === nextValue
          )?.value ?? null)
    setSelectedType(nextType)
    setMaterialsLoaded(true)
    void loadMaterials(nextType, null, false)
  }

  const materialsEmpty = getCourseDetailsEmptyState(
    "materials",
    course.code,
    selectedType
  )
  const qaEmpty = getCourseDetailsEmptyState("qa", course.code)

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <Link
          href="/courses"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
          data-testid="back-to-courses-link"
        >
          <ArrowLeft className="size-3.5" />
          <span>Back to Course Directory</span>
        </Link>
      </div>

      <header
        className="rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-8"
        aria-label="Course Header"
      >
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="text-xs font-medium">
                {course.universityName}
              </Badge>
              <Badge
                variant="outline"
                className="text-xs font-medium text-muted-foreground"
              >
                {course.departmentName}
              </Badge>
            </div>

            <div>
              <h1 className="font-mono text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
                {course.code}
              </h1>
              <p className="mt-1 text-lg font-medium text-muted-foreground">
                {course.name}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span
                data-testid="header-materials-counter"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium",
                  materialsMeta.isZero
                    ? "bg-muted text-muted-foreground"
                    : "border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400"
                )}
              >
                <FileText className="size-3.5" />
                <span>{materialsMeta.label}</span>
              </span>

              <span
                data-testid="header-qa-counter"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium",
                  questionsMeta.isZero
                    ? "bg-muted text-muted-foreground"
                    : "border border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-400"
                )}
              >
                <MessageSquare className="size-3.5" />
                <span>{questionsMeta.label}</span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start">
            <UploadCourseMaterialButton
              universities={universities}
              initialCourseId={course.id}
              initialUniversityId={course.universityId}
            />
            <AskQuestionButton
              initialCourseId={course.id}
              initialUniversityId={course.universityId}
            />
          </div>
        </div>
      </header>

      <div className="mt-8">
        <div className="flex items-center border-b border-border">
          <button
            type="button"
            onClick={() => setActiveTab("materials")}
            className={cn(
              "flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors",
              activeTab === "materials"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
            data-testid="tab-materials"
          >
            <BookOpen className="size-4" />
            <span>Course Materials</span>
            <Badge
              variant={activeTab === "materials" ? "default" : "secondary"}
              className="ml-1 px-1.5 py-0 text-[11px]"
            >
              {course.materialsCount}
            </Badge>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("qa")}
            className={cn(
              "flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors",
              activeTab === "qa"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
            data-testid="tab-qa"
          >
            <MessageSquare className="size-4" />
            <span>Academic Q&amp;A</span>
            <Badge
              variant={activeTab === "qa" ? "default" : "secondary"}
              className="ml-1 px-1.5 py-0 text-[11px]"
            >
              {course.questionsCount}
            </Badge>
          </button>
        </div>

        {activeTab === "materials" ? (
          <div className="mt-6 flex flex-col gap-6">
            <ToggleGroup
              variant="outline"
              size="sm"
              spacing={2}
              value={[selectedType ?? ALL_TYPES_KEY]}
              onValueChange={(next) => {
                const selected = next[0]
                if (!selected) return
                handleTypeChange(selected)
              }}
              className="flex flex-wrap"
              aria-label="Filter course materials by type"
            >
              <ToggleGroupItem
                value={ALL_TYPES_KEY}
                aria-label="All types"
                className={ACTIVE_TOGGLE_CLASSES}
                data-testid="type-filter-all"
              >
                All Types
              </ToggleGroupItem>
              {courseMaterialTypeOptions.map((opt) => (
                <ToggleGroupItem
                  key={opt.value}
                  value={opt.value}
                  aria-label={opt.label}
                  className={ACTIVE_TOGGLE_CLASSES}
                  data-testid={`type-filter-${opt.value}`}
                >
                  {opt.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>

            {materialsError ? (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                <span>{materialsError}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void loadMaterials(selectedType, null, false)}
                >
                  Try again
                </Button>
              </div>
            ) : null}

            {materialsLoading ? (
              <p className="text-sm text-muted-foreground">
                Loading course materials…
              </p>
            ) : materialItems.length === 0 ? (
              <div
                className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-16 text-center"
                data-testid="materials-empty-state"
              >
                <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Upload className="size-6" />
                </div>
                <h3 className="text-base font-semibold text-foreground">
                  {materialsEmpty.title}
                </h3>
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  {materialsEmpty.description}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <UploadCourseMaterialButton
                    universities={universities}
                    initialCourseId={course.id}
                    initialUniversityId={course.universityId}
                  />
                  {selectedType ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleTypeChange(ALL_TYPES_KEY)}
                      data-testid="clear-type-filter-button"
                    >
                      View all materials
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {materialItems.map((mat) => (
                    <div
                      key={mat.id}
                      className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-2xs transition-all hover:border-primary/40 hover:shadow-xs"
                      data-testid={`material-item-${mat.id}`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <Badge
                            variant="secondary"
                            className="text-[11px] capitalize"
                          >
                            {courseMaterialTypePillLabels[
                              mat.courseMaterialType
                            ] ?? mat.courseMaterialType}
                          </Badge>
                          <span className="text-[11px] text-muted-foreground">
                            {formatAcademicPeriod(mat.academicPeriod)}
                          </span>
                        </div>
                        <h3 className="mt-3 line-clamp-2 font-semibold text-foreground">
                          {mat.title}
                        </h3>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3">
                        <span className="text-[11px] text-muted-foreground">
                          {formatRelativeUploadDate(
                            typeof mat.createdAt === "string"
                              ? mat.createdAt
                              : mat.createdAt.toISOString()
                          )}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Link
                            href={`/course-materials/${mat.id}`}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/10"
                            title="Preview Material"
                          >
                            <Eye className="size-3.5" />
                            <span>Preview</span>
                          </Link>
                          <a
                            href={courseMaterialDownloadUrl(mat.id)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                            title="Download file"
                            download
                          >
                            <Download className="size-3.5" />
                            <span>Download</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {materialsHasMore ? (
                  <div className="flex justify-center pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={materialsLoadingMore}
                      onClick={() =>
                        void loadMaterials(selectedType, materialsCursor, true)
                      }
                      data-testid="materials-load-more"
                    >
                      {materialsLoadingMore ? "Loading…" : "Load more"}
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : (
          <div className="mt-6 flex flex-col gap-6">
            {questionsError ? (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                <span>{questionsError}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void loadQuestions(null, false)}
                >
                  Try again
                </Button>
              </div>
            ) : null}

            {questionsLoading ? (
              <p className="text-sm text-muted-foreground">
                Loading questions…
              </p>
            ) : questionItems.length === 0 ? (
              <div
                className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-16 text-center"
                data-testid="qa-empty-state"
              >
                <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-600">
                  <MessageSquarePlus className="size-6" />
                </div>
                <h3 className="text-base font-semibold text-foreground">
                  {qaEmpty.title}
                </h3>
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  {qaEmpty.description}
                </p>
                <div className="mt-5">
                  <AskQuestionButton
                    initialCourseId={course.id}
                    initialUniversityId={course.universityId}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="divide-y divide-border rounded-xl border border-border bg-card">
                  {questionItems.map((q) => (
                    <Link
                      key={q.id}
                      href={`/questions/${q.id}`}
                      className="flex flex-col gap-2 p-5 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                      data-testid={`question-item-${q.id}`}
                    >
                      <div className="space-y-1">
                        <h3 className="text-base font-semibold text-foreground transition-colors hover:text-primary">
                          {stripMarkdown(q.title)}
                        </h3>
                        <p className="line-clamp-1 text-sm text-muted-foreground">
                          {stripMarkdown(q.body)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3 pt-2 sm:pt-0">
                        {q.attachmentCount > 0 ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                            data-testid={`course-question-attachment-count-${q.id}`}
                            aria-label={`${q.attachmentCount} ${
                              q.attachmentCount === 1 ? "image" : "images"
                            }`}
                          >
                            <ImageIcon className="size-3" aria-hidden="true" />
                            <span>{q.attachmentCount}</span>
                          </span>
                        ) : null}
                        <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs font-semibold text-foreground">
                          <span className="text-muted-foreground">
                            Answers:
                          </span>
                          <span>{q.answerCount}</span>
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>

                {questionsHasMore ? (
                  <div className="flex justify-center pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={questionsLoadingMore}
                      onClick={() => void loadQuestions(questionsCursor, true)}
                      data-testid="questions-load-more"
                    >
                      {questionsLoadingMore ? "Loading…" : "Load more"}
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
