"use client"

import * as React from "react"
import Link from "next/link"
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  MessageCircle,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react"
import { Badge } from "@gibiverse/ui/components/badge"
import { Button } from "@gibiverse/ui/components/button"
import { Input } from "@gibiverse/ui/components/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@gibiverse/ui/components/select"
import { cn } from "@gibiverse/ui/lib/utils"
import { client } from "@gibiverse/api-client"
import {
  COURSE_MATERIAL_TYPES,
  DASHBOARD_ANSWER_SORT_OPTIONS,
  DASHBOARD_ANSWER_STATUS_OPTIONS,
  DASHBOARD_MATERIAL_SORT_OPTIONS,
  DASHBOARD_PAGE_SIZE,
  DASHBOARD_QUESTION_SORT_OPTIONS,
  DASHBOARD_QUESTION_STATUS_OPTIONS,
  courseMaterialTypePillLabels,
  dashboardAnswerSortOptions,
  dashboardAnswerStatusOptions,
  dashboardMaterialSortOptions,
  dashboardQuestionSortOptions,
  dashboardQuestionStatusOptions,
  type CourseMaterialType,
  type DashboardAnswerItem,
  type DashboardAnswerSort,
  type DashboardAnswerStatus,
  type DashboardCourseMaterialItem,
  type DashboardCourseOption,
  type DashboardListResponse,
  type DashboardMaterialSort,
  type DashboardQuestionItem,
  type DashboardQuestionSort,
  type DashboardQuestionStatus,
  type DashboardTab,
} from "@gibiverse/shared/types"
import { formatAcademicPeriod } from "@gibiverse/shared/utils"
import { AnswerDeleteDialog } from "@/components/answer-delete-dialog"
import { AnswerEditDialog } from "@/components/answer-edit-dialog"
import { CourseMaterialDeleteDialog } from "@/components/course-material-delete-dialog"
import { CourseMaterialEditDialog } from "@/components/course-material-edit-dialog"
import { CourseMaterialTypeIcon } from "@/components/course-material-type-icon"
import { useDashboardCounts } from "@/components/dashboard-shell"
import { QuestionDeleteDialog } from "@/components/question-delete-dialog"
import { QuestionEditDialog } from "@/components/question-edit-dialog"
import { buildPageWindow } from "@/app/search/presentation"
import { formatRelativeUploadDate } from "@/lib/formatters"
import { stripMarkdown } from "@/lib/markdown"
import {
  buildDashboardUrl,
  defaultDashboardFilters,
  formatEditedLabel,
  formatMatchingCount,
  hasActiveDashboardFilters,
  type DashboardAnswersFilters,
  type DashboardInitialData,
  type DashboardMaterialsFilters,
  type DashboardQuestionsFilters,
} from "./presentation"

const MATERIAL_TYPE_SELECT_OPTIONS: Array<{
  value: CourseMaterialType | "all"
  label: string
}> = [
  { value: "all", label: "All Material Types" },
  ...COURSE_MATERIAL_TYPES.map((value) => ({
    value,
    label: courseMaterialTypePillLabels[value],
  })),
]

function courseSelectLabel(
  courses: DashboardCourseOption[],
  selectedCourseId: string
): string {
  if (!selectedCourseId || selectedCourseId === "all") return "All Courses"
  const match = courses.find((course) => course.id === selectedCourseId)
  return match ? `${match.code} — ${match.name}` : "Selected Course"
}

function PaginationControls({
  page,
  totalPages,
  hasMore,
  disabled,
  onPageChange,
  testIdPrefix,
}: {
  page: number
  totalPages: number
  hasMore: boolean
  disabled: boolean
  onPageChange: (page: number) => void
  testIdPrefix: string
}) {
  if (totalPages <= 1) return null
  const pages = buildPageWindow(page, totalPages)

  return (
    <nav
      aria-label="Dashboard pagination"
      data-testid={`${testIdPrefix}-pagination`}
      className="flex flex-wrap items-center justify-center gap-2 pt-2"
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || page <= 1}
        onClick={() => onPageChange(page - 1)}
        data-testid={`${testIdPrefix}-pagination-prev`}
      >
        <ChevronLeft data-icon="inline-start" />
        Prev
      </Button>
      {pages.map((pageNumber) => (
        <Button
          key={pageNumber}
          type="button"
          variant={pageNumber === page ? "default" : "outline"}
          size="sm"
          disabled={disabled}
          aria-current={pageNumber === page ? "page" : undefined}
          onClick={() => onPageChange(pageNumber)}
          data-testid={`${testIdPrefix}-pagination-page-${pageNumber}`}
        >
          {pageNumber}
        </Button>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || !hasMore}
        onClick={() => onPageChange(page + 1)}
        data-testid={`${testIdPrefix}-pagination-next`}
      >
        Next
        <ChevronRight data-icon="inline-end" />
      </Button>
    </nav>
  )
}

function DashboardHeader({ tab }: { tab: DashboardTab }) {
  if (tab === "questions") {
    return (
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            My Questions
          </h1>
          <p className="text-sm text-muted-foreground">
            Browse, filter, edit, and delete Questions you have asked across
            your courses.
          </p>
        </div>
        <Button
          size="sm"
          nativeButton={false}
          render={<Link href="/questions/ask" />}
        >
          <Plus data-icon="inline-start" />
          Ask Question
        </Button>
      </div>
    )
  }

  if (tab === "answers") {
    return (
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            My Answers
          </h1>
          <p className="text-sm text-muted-foreground">
            Review, filter, edit, and delete Answers you have posted.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link href="/questions" />}
        >
          Browse Questions
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          My Course Materials
        </h1>
        <p className="text-sm text-muted-foreground">
          Browse, search, filter, edit, and delete Course Materials you have
          shared.
        </p>
      </div>
      <Button
        size="sm"
        nativeButton={false}
        render={<Link href="/course-materials/upload" />}
      >
        <Plus data-icon="inline-start" />
        Upload Course Material
      </Button>
    </div>
  )
}

function MaterialsDashboardView({
  initialData,
  initialFilters,
}: {
  initialData: DashboardListResponse<DashboardCourseMaterialItem>
  initialFilters: DashboardMaterialsFilters
}) {
  const { setCounts } = useDashboardCounts()
  const [data, setData] = React.useState(initialData)
  const [filters, setFilters] = React.useState(initialFilters)
  const [searchInput, setSearchInput] = React.useState(initialFilters.q)
  const [isLoading, setIsLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [editing, setEditing] =
    React.useState<DashboardCourseMaterialItem | null>(null)
  const [deleting, setDeleting] =
    React.useState<DashboardCourseMaterialItem | null>(null)
  const abortRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    setCounts(initialData.counts)
  }, [initialData.counts, setCounts])

  const fetchMaterials = React.useCallback(
    async (
      nextFilters: DashboardMaterialsFilters,
      options?: { updateUrl?: boolean }
    ) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setFilters(nextFilters)
      if (options?.updateUrl !== false && typeof window !== "undefined") {
        window.history.replaceState(
          null,
          "",
          buildDashboardUrl("materials", nextFilters)
        )
      }

      setIsLoading(true)
      setError(null)
      try {
        const res = await client.api.dashboard["course-materials"].$get(
          {
            query: {
              q: nextFilters.q.trim() || undefined,
              course:
                nextFilters.course && nextFilters.course !== "all"
                  ? nextFilters.course
                  : undefined,
              type:
                nextFilters.type && nextFilters.type !== "all"
                  ? nextFilters.type
                  : undefined,
              sort: nextFilters.sort,
              page: String(nextFilters.page),
              pageSize: String(DASHBOARD_PAGE_SIZE),
            },
          },
          { init: { signal: controller.signal } }
        )
        if (!res.ok) {
          throw new Error("Could not load your Course Materials.")
        }
        const payload =
          (await res.json()) as DashboardListResponse<DashboardCourseMaterialItem>
        if (controller.signal.aborted) return
        setData(payload)
        setCounts(payload.counts)
      } catch (err) {
        if (controller.signal.aborted) return
        setError(
          err instanceof Error
            ? err.message
            : "Could not load your Course Materials."
        )
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    },
    [setCounts]
  )

  React.useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  React.useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === filters.q.trim()) return
    const timer = window.setTimeout(() => {
      void fetchMaterials({ ...filters, q: trimmed, page: 1 })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchInput, filters, fetchMaterials])

  const activeFilters = hasActiveDashboardFilters("materials", filters)

  function handleReset() {
    setSearchInput("")
    void fetchMaterials(defaultDashboardFilters("materials"))
  }

  function handleDeleted(deletedId: string) {
    const remainingOnPage = data.items.filter((item) => item.id !== deletedId)
    const nextCounts = {
      ...data.counts,
      materials: Math.max(0, data.counts.materials - 1),
    }
    setData((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== deletedId),
      total: Math.max(0, prev.total - 1),
      counts: nextCounts,
    }))
    setCounts(nextCounts)
    const targetPage =
      remainingOnPage.length === 0 && filters.page > 1
        ? filters.page - 1
        : filters.page
    void fetchMaterials({ ...filters, page: targetPage })
  }

  const courseLabel = courseSelectLabel(data.courses, filters.course)
  const typeLabel =
    MATERIAL_TYPE_SELECT_OPTIONS.find((opt) => opt.value === filters.type)
      ?.label ?? "All Material Types"
  const sortLabel =
    dashboardMaterialSortOptions.find((opt) => opt.value === filters.sort)
      ?.label ?? "Newest first"

  return (
    <div className="flex flex-col gap-5" data-testid="dashboard-materials-view">
      <DashboardHeader tab="materials" />

      <div
        className="flex flex-wrap items-center gap-2.5"
        role="search"
        aria-label="Filter my course materials"
      >
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search title, course code, or period…"
            aria-label="Search course materials"
            className="h-8 pr-3 pl-8 text-sm"
            data-testid="dashboard-search-input"
          />
        </div>

        <Select
          value={filters.course || "all"}
          onValueChange={(value) => {
            const nextCourse = !value || value === "all" ? "" : value
            void fetchMaterials({ ...filters, course: nextCourse, page: 1 })
          }}
        >
          <SelectTrigger
            className="w-full sm:w-44"
            aria-label="Filter by course"
            data-testid="dashboard-course-select"
          >
            <SelectValue>{courseLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Courses</SelectItem>
            {data.courses.map((course) => (
              <SelectItem key={course.id} value={course.id}>
                {course.code} — {course.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.type}
          onValueChange={(value) => {
            const nextType =
              value && value !== "all"
                ? (COURSE_MATERIAL_TYPES.find((item) => item === value) ??
                  "all")
                : "all"
            void fetchMaterials({ ...filters, type: nextType, page: 1 })
          }}
        >
          <SelectTrigger
            className="w-full sm:w-44"
            aria-label="Filter by Course Material Type"
            data-testid="dashboard-type-select"
          >
            <SelectValue>{typeLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {MATERIAL_TYPE_SELECT_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.sort}
          onValueChange={(value) => {
            const nextSort =
              DASHBOARD_MATERIAL_SORT_OPTIONS.find((item) => item === value) ??
              "newest"
            void fetchMaterials({
              ...filters,
              sort: nextSort as DashboardMaterialSort,
              page: 1,
            })
          }}
        >
          <SelectTrigger
            className="w-full sm:w-40"
            aria-label="Sort by"
            data-testid="dashboard-sort-select"
          >
            <SelectValue>{sortLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {dashboardMaterialSortOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span data-testid="dashboard-matching-count">
          {formatMatchingCount(
            data.items.length,
            data.total,
            "Course Material",
            "Course Materials"
          )}
        </span>
        {activeFilters ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            data-testid="dashboard-reset-filters"
          >
            <RotateCcw data-icon="inline-start" />
            Reset filters
          </Button>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void fetchMaterials(filters)}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {data.items.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center"
          data-testid="dashboard-empty-state"
        >
          <h2 className="text-base font-semibold text-foreground">
            {activeFilters
              ? "No Course Materials match these filters"
              : "No Course Materials yet"}
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {activeFilters
              ? "Try adjusting your search or resetting the filters."
              : "Upload your first exam, notes, slides, assignment, or lab material to see it here."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {activeFilters ? (
              <Button variant="outline" size="sm" onClick={handleReset}>
                Reset filters
              </Button>
            ) : (
              <Button
                size="sm"
                nativeButton={false}
                render={<Link href="/course-materials/upload" />}
              >
                <Plus data-icon="inline-start" />
                Upload Course Material
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div
          className={cn(
            "flex flex-col gap-3 transition-opacity",
            isLoading ? "opacity-60" : "opacity-100"
          )}
          data-testid="dashboard-materials-list"
        >
          {data.items.map((item) => {
            const editedLabel = formatEditedLabel(item.editedAt)
            return (
              <article
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between"
                data-testid={`dashboard-material-row-${item.id}`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted/60">
                    <CourseMaterialTypeIcon
                      courseMaterialType={item.courseMaterialType}
                    />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant="secondary"
                        className="font-mono text-[11px]"
                      >
                        {item.courseCode}
                      </Badge>
                      <Badge variant="outline" className="text-[11px]">
                        {courseMaterialTypePillLabels[item.courseMaterialType]}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {formatAcademicPeriod(item.academicPeriod)}
                      </span>
                    </div>
                    <h2 className="truncate text-base font-semibold text-foreground">
                      <Link
                        href={`/course-materials/${item.id}`}
                        className="hover:text-primary hover:underline"
                      >
                        {item.title}
                      </Link>
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="truncate">{item.universityName}</span>
                      <span aria-hidden="true">·</span>
                      <time dateTime={item.createdAt}>
                        {formatRelativeUploadDate(item.createdAt)}
                      </time>
                      {editedLabel ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{editedLabel}</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditing(item)}
                    data-testid={`dashboard-material-edit-${item.id}`}
                  >
                    <Pencil data-icon="inline-start" />
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => setDeleting(item)}
                    data-testid={`dashboard-material-delete-${item.id}`}
                  >
                    <Trash2 data-icon="inline-start" />
                    Delete
                  </Button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <PaginationControls
        page={data.page}
        totalPages={data.totalPages}
        hasMore={data.hasMore}
        disabled={isLoading}
        onPageChange={(nextPage) =>
          void fetchMaterials({ ...filters, page: nextPage })
        }
        testIdPrefix="dashboard"
      />

      {editing ? (
        <CourseMaterialEditDialog
          open={Boolean(editing)}
          onOpenChange={(open) => {
            if (!open) setEditing(null)
          }}
          courseMaterial={editing}
          onSaved={() => {
            void fetchMaterials(filters)
          }}
        />
      ) : null}

      {deleting ? (
        <CourseMaterialDeleteDialog
          open={Boolean(deleting)}
          onOpenChange={(open) => {
            if (!open) setDeleting(null)
          }}
          courseMaterial={deleting}
          onDeleted={handleDeleted}
        />
      ) : null}
    </div>
  )
}

function QuestionsDashboardView({
  initialData,
  initialFilters,
}: {
  initialData: DashboardListResponse<DashboardQuestionItem>
  initialFilters: DashboardQuestionsFilters
}) {
  const { setCounts } = useDashboardCounts()
  const [data, setData] = React.useState(initialData)
  const [filters, setFilters] = React.useState(initialFilters)
  const [searchInput, setSearchInput] = React.useState(initialFilters.q)
  const [isLoading, setIsLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [editing, setEditing] = React.useState<DashboardQuestionItem | null>(
    null
  )
  const [deleting, setDeleting] = React.useState<DashboardQuestionItem | null>(
    null
  )
  const abortRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    setCounts(initialData.counts)
  }, [initialData.counts, setCounts])

  const fetchQuestions = React.useCallback(
    async (
      nextFilters: DashboardQuestionsFilters,
      options?: { updateUrl?: boolean }
    ) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setFilters(nextFilters)
      if (options?.updateUrl !== false && typeof window !== "undefined") {
        window.history.replaceState(
          null,
          "",
          buildDashboardUrl("questions", nextFilters)
        )
      }

      setIsLoading(true)
      setError(null)
      try {
        const res = await client.api.dashboard.questions.$get(
          {
            query: {
              q: nextFilters.q.trim() || undefined,
              course:
                nextFilters.course && nextFilters.course !== "all"
                  ? nextFilters.course
                  : undefined,
              status: nextFilters.status,
              sort: nextFilters.sort,
              page: String(nextFilters.page),
              pageSize: String(DASHBOARD_PAGE_SIZE),
            },
          },
          { init: { signal: controller.signal } }
        )
        if (!res.ok) {
          throw new Error("Could not load your Questions.")
        }
        const payload =
          (await res.json()) as DashboardListResponse<DashboardQuestionItem>
        if (controller.signal.aborted) return
        setData(payload)
        setCounts(payload.counts)
      } catch (err) {
        if (controller.signal.aborted) return
        setError(
          err instanceof Error ? err.message : "Could not load your Questions."
        )
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    },
    [setCounts]
  )

  React.useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  React.useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === filters.q.trim()) return
    const timer = window.setTimeout(() => {
      void fetchQuestions({ ...filters, q: trimmed, page: 1 })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchInput, filters, fetchQuestions])

  const activeFilters = hasActiveDashboardFilters("questions", filters)

  function handleReset() {
    setSearchInput("")
    void fetchQuestions(defaultDashboardFilters("questions"))
  }

  function handleDeleted(deletedId: string) {
    const remainingOnPage = data.items.filter((item) => item.id !== deletedId)
    const nextCounts = {
      ...data.counts,
      questions: Math.max(0, data.counts.questions - 1),
    }
    setData((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== deletedId),
      total: Math.max(0, prev.total - 1),
      counts: nextCounts,
    }))
    setCounts(nextCounts)
    const targetPage =
      remainingOnPage.length === 0 && filters.page > 1
        ? filters.page - 1
        : filters.page
    void fetchQuestions({ ...filters, page: targetPage })
  }

  const courseLabel = courseSelectLabel(data.courses, filters.course)
  const statusLabel =
    dashboardQuestionStatusOptions.find((opt) => opt.value === filters.status)
      ?.label ?? "All Statuses"
  const sortLabel =
    dashboardQuestionSortOptions.find((opt) => opt.value === filters.sort)
      ?.label ?? "Newest first"

  return (
    <div className="flex flex-col gap-5" data-testid="dashboard-questions-view">
      <DashboardHeader tab="questions" />

      <div
        className="flex flex-wrap items-center gap-2.5"
        role="search"
        aria-label="Filter my questions"
      >
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search title, body, or course code…"
            aria-label="Search questions"
            className="h-8 pr-3 pl-8 text-sm"
            data-testid="dashboard-search-input"
          />
        </div>

        <Select
          value={filters.course || "all"}
          onValueChange={(value) => {
            const nextCourse = !value || value === "all" ? "" : value
            void fetchQuestions({ ...filters, course: nextCourse, page: 1 })
          }}
        >
          <SelectTrigger
            className="w-full sm:w-44"
            aria-label="Filter by course"
            data-testid="dashboard-course-select"
          >
            <SelectValue>{courseLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Courses</SelectItem>
            {data.courses.map((course) => (
              <SelectItem key={course.id} value={course.id}>
                {course.code} — {course.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.status}
          onValueChange={(value) => {
            const nextStatus =
              DASHBOARD_QUESTION_STATUS_OPTIONS.find(
                (item) => item === value
              ) ?? "all"
            void fetchQuestions({
              ...filters,
              status: nextStatus as DashboardQuestionStatus,
              page: 1,
            })
          }}
        >
          <SelectTrigger
            className="w-full sm:w-48"
            aria-label="Filter by status"
            data-testid="dashboard-status-select"
          >
            <SelectValue>{statusLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {dashboardQuestionStatusOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.sort}
          onValueChange={(value) => {
            const nextSort =
              DASHBOARD_QUESTION_SORT_OPTIONS.find((item) => item === value) ??
              "newest"
            void fetchQuestions({
              ...filters,
              sort: nextSort as DashboardQuestionSort,
              page: 1,
            })
          }}
        >
          <SelectTrigger
            className="w-full sm:w-40"
            aria-label="Sort by"
            data-testid="dashboard-sort-select"
          >
            <SelectValue>{sortLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {dashboardQuestionSortOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span data-testid="dashboard-matching-count">
          {formatMatchingCount(
            data.items.length,
            data.total,
            "Question",
            "Questions"
          )}
        </span>
        {activeFilters ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            data-testid="dashboard-reset-filters"
          >
            <RotateCcw data-icon="inline-start" />
            Reset filters
          </Button>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void fetchQuestions(filters)}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {data.items.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center"
          data-testid="dashboard-empty-state"
        >
          <h2 className="text-base font-semibold text-foreground">
            {activeFilters
              ? "No Questions match these filters"
              : "No Questions yet"}
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {activeFilters
              ? "Try adjusting your search or resetting the filters."
              : "Ask your first course-scoped Question to start a discussion."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {activeFilters ? (
              <Button variant="outline" size="sm" onClick={handleReset}>
                Reset filters
              </Button>
            ) : (
              <Button
                size="sm"
                nativeButton={false}
                render={<Link href="/questions/ask" />}
              >
                <Plus data-icon="inline-start" />
                Ask Question
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div
          className={cn(
            "flex flex-col gap-3 transition-opacity",
            isLoading ? "opacity-60" : "opacity-100"
          )}
          data-testid="dashboard-questions-list"
        >
          {data.items.map((item) => {
            const editedLabel = formatEditedLabel(item.editedAt)
            const hasAccepted = Boolean(item.acceptedAnswerId)
            const hasAnswers = item.answerCount > 0
            return (
              <article
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs"
                data-testid={`dashboard-question-row-${item.id}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <Badge
                      variant="secondary"
                      className="font-mono text-[11px]"
                    >
                      {item.courseCode}
                    </Badge>
                    <span className="truncate">{item.universityName}</span>
                    {hasAccepted ? (
                      <Badge
                        variant="default"
                        className="gap-1 text-[11px]"
                        data-testid={`dashboard-question-accepted-${item.id}`}
                      >
                        <CheckCircle2 className="size-3" aria-hidden="true" />
                        Accepted Answer
                      </Badge>
                    ) : null}
                  </div>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
                      hasAnswers
                        ? "bg-primary/10 text-primary"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    <MessageCircle className="size-3" aria-hidden="true" />
                    {item.answerCount}{" "}
                    {item.answerCount === 1 ? "answer" : "answers"}
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  <h2 className="text-base font-semibold text-foreground">
                    <Link
                      href={`/questions/${item.id}`}
                      className="hover:text-primary hover:underline"
                    >
                      {stripMarkdown(item.title)}
                    </Link>
                  </h2>
                  <p className="line-clamp-2 text-sm text-muted-foreground">
                    {stripMarkdown(item.body)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {item.attachmentCount > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium">
                        <ImageIcon className="size-3" aria-hidden="true" />
                        {item.attachmentCount}
                      </span>
                    ) : null}
                    <time dateTime={item.createdAt}>
                      {formatRelativeUploadDate(item.createdAt)}
                    </time>
                    {editedLabel ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{editedLabel}</span>
                      </>
                    ) : null}
                  </div>

                  <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center">
                    {hasAnswers ? (
                      <span className="text-xs text-muted-foreground">
                        Cannot delete a question that has answers
                      </span>
                    ) : null}
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setEditing(item)}
                        data-testid={`dashboard-question-edit-${item.id}`}
                      >
                        <Pencil data-icon="inline-start" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={hasAnswers}
                        title={
                          hasAnswers
                            ? "Cannot delete a question that has answers"
                            : undefined
                        }
                        onClick={() => setDeleting(item)}
                        data-testid={`dashboard-question-delete-${item.id}`}
                      >
                        <Trash2 data-icon="inline-start" />
                        Delete
                      </Button>
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <PaginationControls
        page={data.page}
        totalPages={data.totalPages}
        hasMore={data.hasMore}
        disabled={isLoading}
        onPageChange={(nextPage) =>
          void fetchQuestions({ ...filters, page: nextPage })
        }
        testIdPrefix="dashboard"
      />

      {editing ? (
        <QuestionEditDialog
          open={Boolean(editing)}
          onOpenChange={(open) => {
            if (!open) setEditing(null)
          }}
          question={editing}
          onSaved={() => {
            void fetchQuestions(filters)
          }}
        />
      ) : null}

      {deleting ? (
        <QuestionDeleteDialog
          open={Boolean(deleting)}
          onOpenChange={(open) => {
            if (!open) setDeleting(null)
          }}
          question={deleting}
          onDeleted={handleDeleted}
        />
      ) : null}
    </div>
  )
}

function AnswersDashboardView({
  initialData,
  initialFilters,
}: {
  initialData: DashboardListResponse<DashboardAnswerItem>
  initialFilters: DashboardAnswersFilters
}) {
  const { setCounts } = useDashboardCounts()
  const [data, setData] = React.useState(initialData)
  const [filters, setFilters] = React.useState(initialFilters)
  const [searchInput, setSearchInput] = React.useState(initialFilters.q)
  const [isLoading, setIsLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [editing, setEditing] = React.useState<DashboardAnswerItem | null>(null)
  const [deleting, setDeleting] = React.useState<DashboardAnswerItem | null>(
    null
  )
  const abortRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    setCounts(initialData.counts)
  }, [initialData.counts, setCounts])

  const fetchAnswers = React.useCallback(
    async (
      nextFilters: DashboardAnswersFilters,
      options?: { updateUrl?: boolean }
    ) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setFilters(nextFilters)
      if (options?.updateUrl !== false && typeof window !== "undefined") {
        window.history.replaceState(
          null,
          "",
          buildDashboardUrl("answers", nextFilters)
        )
      }

      setIsLoading(true)
      setError(null)
      try {
        const res = await client.api.dashboard.answers.$get(
          {
            query: {
              q: nextFilters.q.trim() || undefined,
              course:
                nextFilters.course && nextFilters.course !== "all"
                  ? nextFilters.course
                  : undefined,
              status: nextFilters.status,
              sort: nextFilters.sort,
              page: String(nextFilters.page),
              pageSize: String(DASHBOARD_PAGE_SIZE),
            },
          },
          { init: { signal: controller.signal } }
        )
        if (!res.ok) {
          throw new Error("Could not load your Answers.")
        }
        const payload =
          (await res.json()) as DashboardListResponse<DashboardAnswerItem>
        if (controller.signal.aborted) return
        setData(payload)
        setCounts(payload.counts)
      } catch (err) {
        if (controller.signal.aborted) return
        setError(
          err instanceof Error ? err.message : "Could not load your Answers."
        )
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    },
    [setCounts]
  )

  React.useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  React.useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === filters.q.trim()) return
    const timer = window.setTimeout(() => {
      void fetchAnswers({ ...filters, q: trimmed, page: 1 })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchInput, filters, fetchAnswers])

  const activeFilters = hasActiveDashboardFilters("answers", filters)

  function handleReset() {
    setSearchInput("")
    void fetchAnswers(defaultDashboardFilters("answers"))
  }

  function handleDeleted(deletedId: string) {
    const remainingOnPage = data.items.filter((item) => item.id !== deletedId)
    const nextCounts = {
      ...data.counts,
      answers: Math.max(0, data.counts.answers - 1),
    }
    setData((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== deletedId),
      total: Math.max(0, prev.total - 1),
      counts: nextCounts,
    }))
    setCounts(nextCounts)
    const targetPage =
      remainingOnPage.length === 0 && filters.page > 1
        ? filters.page - 1
        : filters.page
    void fetchAnswers({ ...filters, page: targetPage })
  }

  const courseLabel = courseSelectLabel(data.courses, filters.course)
  const statusLabel =
    dashboardAnswerStatusOptions.find((opt) => opt.value === filters.status)
      ?.label ?? "All Answers"
  const sortLabel =
    dashboardAnswerSortOptions.find((opt) => opt.value === filters.sort)
      ?.label ?? "Newest first"

  return (
    <div className="flex flex-col gap-5" data-testid="dashboard-answers-view">
      <DashboardHeader tab="answers" />

      <div
        className="flex flex-wrap items-center gap-2.5"
        role="search"
        aria-label="Filter my answers"
      >
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search question title, answer text, or course code…"
            aria-label="Search answers"
            className="h-8 pr-3 pl-8 text-sm"
            data-testid="dashboard-search-input"
          />
        </div>

        <Select
          value={filters.course || "all"}
          onValueChange={(value) => {
            const nextCourse = !value || value === "all" ? "" : value
            void fetchAnswers({ ...filters, course: nextCourse, page: 1 })
          }}
        >
          <SelectTrigger
            className="w-full sm:w-44"
            aria-label="Filter by course"
            data-testid="dashboard-course-select"
          >
            <SelectValue>{courseLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Courses</SelectItem>
            {data.courses.map((course) => (
              <SelectItem key={course.id} value={course.id}>
                {course.code} — {course.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.status}
          onValueChange={(value) => {
            const nextStatus =
              DASHBOARD_ANSWER_STATUS_OPTIONS.find((item) => item === value) ??
              "all"
            void fetchAnswers({
              ...filters,
              status: nextStatus as DashboardAnswerStatus,
              page: 1,
            })
          }}
        >
          <SelectTrigger
            className="w-full sm:w-48"
            aria-label="Filter by status"
            data-testid="dashboard-status-select"
          >
            <SelectValue>{statusLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {dashboardAnswerStatusOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.sort}
          onValueChange={(value) => {
            const nextSort =
              DASHBOARD_ANSWER_SORT_OPTIONS.find((item) => item === value) ??
              "newest"
            void fetchAnswers({
              ...filters,
              sort: nextSort as DashboardAnswerSort,
              page: 1,
            })
          }}
        >
          <SelectTrigger
            className="w-full sm:w-40"
            aria-label="Sort by"
            data-testid="dashboard-sort-select"
          >
            <SelectValue>{sortLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {dashboardAnswerSortOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span data-testid="dashboard-matching-count">
          {formatMatchingCount(
            data.items.length,
            data.total,
            "Answer",
            "Answers"
          )}
        </span>
        {activeFilters ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            data-testid="dashboard-reset-filters"
          >
            <RotateCcw data-icon="inline-start" />
            Reset filters
          </Button>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void fetchAnswers(filters)}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {data.items.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center"
          data-testid="dashboard-empty-state"
        >
          <h2 className="text-base font-semibold text-foreground">
            {activeFilters
              ? "No Answers match these filters"
              : "No Answers yet"}
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {activeFilters
              ? "Try adjusting your search or resetting the filters."
              : "Browse open Questions and post an Answer to help other students."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {activeFilters ? (
              <Button variant="outline" size="sm" onClick={handleReset}>
                Reset filters
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href="/questions" />}
              >
                Browse Questions
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div
          className={cn(
            "flex flex-col gap-3 transition-opacity",
            isLoading ? "opacity-60" : "opacity-100"
          )}
          data-testid="dashboard-answers-list"
        >
          {data.items.map((item) => {
            const editedLabel = formatEditedLabel(item.editedAt)
            return (
              <article
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs"
                data-testid={`dashboard-answer-row-${item.id}`}
              >
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <Badge variant="secondary" className="font-mono text-[11px]">
                    {item.courseCode}
                  </Badge>
                  <span className="truncate">{item.universityName}</span>
                  {item.isAccepted ? (
                    <Badge
                      variant="default"
                      className="gap-1 text-[11px]"
                      data-testid={`dashboard-answer-accepted-${item.id}`}
                    >
                      <CheckCircle2 className="size-3" aria-hidden="true" />
                      Accepted Answer
                    </Badge>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1">
                  <h2 className="text-base font-semibold text-foreground">
                    <Link
                      href={`/questions/${item.questionId}#answer-${item.id}`}
                      className="hover:text-primary hover:underline"
                    >
                      {stripMarkdown(item.questionTitle)}
                    </Link>
                  </h2>
                  <p className="line-clamp-3 text-sm text-muted-foreground">
                    {stripMarkdown(item.body)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {item.attachmentCount > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium">
                        <ImageIcon className="size-3" aria-hidden="true" />
                        {item.attachmentCount}
                      </span>
                    ) : null}
                    <time dateTime={item.createdAt}>
                      {formatRelativeUploadDate(item.createdAt)}
                    </time>
                    {editedLabel ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{editedLabel}</span>
                      </>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditing(item)}
                      data-testid={`dashboard-answer-edit-${item.id}`}
                    >
                      <Pencil data-icon="inline-start" />
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => setDeleting(item)}
                      data-testid={`dashboard-answer-delete-${item.id}`}
                    >
                      <Trash2 data-icon="inline-start" />
                      Delete
                    </Button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <PaginationControls
        page={data.page}
        totalPages={data.totalPages}
        hasMore={data.hasMore}
        disabled={isLoading}
        onPageChange={(nextPage) =>
          void fetchAnswers({ ...filters, page: nextPage })
        }
        testIdPrefix="dashboard"
      />

      <AnswerEditDialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
        answer={editing}
        onSaved={(updated) => {
          setData((prev) => ({
            ...prev,
            items: prev.items.map((row) =>
              row.id === updated.id
                ? {
                    ...row,
                    body: updated.body,
                    editedAt: updated.editedAt
                      ? String(updated.editedAt)
                      : null,
                    updatedAt: String(updated.updatedAt),
                    attachments: updated.attachments,
                    attachmentCount: updated.attachments.length,
                  }
                : row
            ),
          }))
          void fetchAnswers(filters)
        }}
      />

      <AnswerDeleteDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        questionId={deleting?.questionId ?? ""}
        answer={
          deleting
            ? { id: deleting.id, studentName: deleting.studentName }
            : null
        }
        isAccepted={deleting?.isAccepted ?? false}
        skipRouterRefresh
        onDeleted={handleDeleted}
      />
    </div>
  )
}

export function DashboardClient({
  initialData,
  initialMaterialsFilters,
  initialQuestionsFilters,
  initialAnswersFilters,
}: {
  initialData: DashboardInitialData
  initialMaterialsFilters: DashboardMaterialsFilters
  initialQuestionsFilters: DashboardQuestionsFilters
  initialAnswersFilters: DashboardAnswersFilters
}) {
  if (initialData.tab === "questions") {
    return (
      <QuestionsDashboardView
        key={`questions-${JSON.stringify(initialQuestionsFilters)}`}
        initialData={initialData.data}
        initialFilters={initialQuestionsFilters}
      />
    )
  }

  if (initialData.tab === "answers") {
    return (
      <AnswersDashboardView
        key={`answers-${JSON.stringify(initialAnswersFilters)}`}
        initialData={initialData.data}
        initialFilters={initialAnswersFilters}
      />
    )
  }

  return (
    <MaterialsDashboardView
      key={`materials-${JSON.stringify(initialMaterialsFilters)}`}
      initialData={initialData.data}
      initialFilters={initialMaterialsFilters}
    />
  )
}
