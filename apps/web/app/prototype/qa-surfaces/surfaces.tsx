"use client"

// PROTOTYPE ONLY — shared page frames for the six surfaces. The variant-specific
// pieces (filter bar, gallery, upload tray, attachment badge) are injected via
// `kit` so each variant can rearrange them freely.

import * as React from "react"
import {
  ArrowLeft,
  Bold,
  Check,
  Code,
  Eye,
  Italic,
  List,
  MessageCircle,
  Plus,
  Send,
  Sigma,
  SquareSigma,
  Terminal,
  Upload,
} from "lucide-react"
import { Badge } from "@gibiverse/ui/components/badge"
import { Button } from "@gibiverse/ui/components/button"
import { Input } from "@gibiverse/ui/components/input"
import { Label } from "@gibiverse/ui/components/label"
import { Textarea } from "@gibiverse/ui/components/textarea"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gibiverse/ui/components/toggle-group"
import { cn } from "@gibiverse/ui/lib/utils"
import { ACTIVE_TOGGLE_CLASSES } from "@/lib/toggle-styles"
import {
  PrototypeCombobox,
  useCourseSearch,
  useUniversitySearch,
} from "./combobox"
import {
  attachmentSet,
  findCourse,
  MOCK_ATTACHMENTS,
  MOCK_COURSES,
  MOCK_MATERIALS,
  MOCK_QUESTIONS,
  relativeDate,
  SEARCH_COUNTS,
  type MockQuestion,
} from "./mock-data"
import {
  MAX_ATTACHMENTS,
  type DraftAttachment,
  type FilterBarProps,
  type FilterKind,
  type GalleryProps,
  type UploadTrayProps,
} from "./types"

export type VariantKit = {
  FilterBar: React.ComponentType<FilterBarProps>
  Gallery: React.ComponentType<GalleryProps>
  UploadTray: React.ComponentType<UploadTrayProps>
  AttachmentBadge: React.ComponentType<{ count: number }>
  badgePlacement: "header" | "footer" | "title"
}

export type SurfaceKey =
  "questions" | "materials" | "courses" | "search" | "detail" | "ask"

// ---------------------------------------------------------------------------
// Shared filter state
// ---------------------------------------------------------------------------

function useFilterState(initialSort: string) {
  const [universityId, setUniversityId] = React.useState<string | null>(null)
  const [courseId, setCourseId] = React.useState<string | null>(null)
  const [departmentId, setDepartmentId] = React.useState<string | null>(null)
  const [sort, setSort] = React.useState(initialSort)
  const [materialType, setMaterialType] = React.useState("All")
  const [unanswered, setUnanswered] = React.useState(false)

  const hasActiveFilters = Boolean(
    universityId ||
    courseId ||
    departmentId ||
    unanswered ||
    materialType !== "All" ||
    sort !== initialSort
  )

  const reset = () => {
    setUniversityId(null)
    setCourseId(null)
    setDepartmentId(null)
    setSort(initialSort)
    setMaterialType("All")
    setUnanswered(false)
  }

  return {
    universityId,
    setUniversityId,
    courseId,
    setCourseId,
    departmentId,
    setDepartmentId,
    sort,
    setSort,
    materialType,
    setMaterialType,
    unanswered,
    setUnanswered,
    hasActiveFilters,
    reset,
  }
}

// ---------------------------------------------------------------------------
// Small shared pieces
// ---------------------------------------------------------------------------

function PageHeader({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {title}
        </h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  )
}

function LoadMore({ label = "Load more" }: { label?: string }) {
  return (
    <div className="flex justify-center pt-2">
      <Button type="button" variant="outline" size="sm">
        {label}
      </Button>
    </div>
  )
}

function Pager({ page, totalPages }: { page: number; totalPages: number }) {
  return (
    <nav
      className="flex flex-wrap items-center justify-center gap-1 pt-2"
      aria-label="Pagination"
    >
      <Button type="button" variant="outline" size="sm" disabled={page <= 1}>
        Previous
      </Button>
      {Array.from({ length: totalPages }, (_, index) => index + 1).map(
        (number) => (
          <Button
            key={number}
            type="button"
            variant={number === page ? "default" : "outline"}
            size="sm"
            aria-current={number === page ? "page" : undefined}
          >
            {number}
          </Button>
        )
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page >= totalPages}
      >
        Next
      </Button>
    </nav>
  )
}

// ---------------------------------------------------------------------------
// Question card (v2: no votes)
// ---------------------------------------------------------------------------

function QuestionRow({
  question,
  kit,
}: {
  question: MockQuestion
  kit: VariantKit
}) {
  const course = findCourse(question.courseId)
  const { AttachmentBadge } = kit

  const badge =
    question.attachmentCount > 0 ? (
      <AttachmentBadge count={question.attachmentCount} />
    ) : null

  return (
    <article
      className="group flex flex-col gap-2.5 rounded-xl border border-border bg-card p-5 shadow-xs transition-all hover:border-foreground/20 hover:shadow-md"
      data-testid={`question-card-${question.id}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <span className="truncate font-medium text-foreground/80">
            Addis Ababa University
          </span>
          <span aria-hidden="true" className="text-muted-foreground/50">
            ·
          </span>
          <Badge variant="secondary" className="font-mono text-[11px]">
            {course?.code}
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          {kit.badgePlacement === "header" ? badge : null}
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
              question.answerCount > 0
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
                : "bg-muted text-muted-foreground"
            )}
          >
            <MessageCircle className="size-3.5" aria-hidden="true" />
            {question.answerCount}{" "}
            {question.answerCount === 1 ? "answer" : "answers"}
          </span>
        </div>
      </div>

      <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold text-foreground transition-colors group-hover:text-primary">
        {kit.badgePlacement === "title" ? badge : null}
        <span className="hover:underline">{question.title}</span>
      </h3>

      <p className="line-clamp-2 text-sm text-muted-foreground">
        {question.excerpt}
      </p>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2 text-xs text-muted-foreground">
        <span>Asked by {question.authorName}</span>
        <div className="flex items-center gap-3">
          {kit.badgePlacement === "footer" ? badge : null}
          <time dateTime={question.createdAt}>
            {relativeDate(question.createdAt)}
          </time>
        </div>
      </div>
    </article>
  )
}

// ---------------------------------------------------------------------------
// 1. Questions catalog
// ---------------------------------------------------------------------------

export function QuestionsSurface({ kit }: { kit: VariantKit }) {
  const filters = useFilterState("newest")
  const questions = MOCK_QUESTIONS.filter((question) => {
    const course = findCourse(question.courseId)
    if (filters.universityId && course?.universityId !== filters.universityId)
      return false
    if (filters.courseId && question.courseId !== filters.courseId) return false
    if (filters.unanswered && question.answerCount > 0) return false
    return true
  })

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Questions"
        description="Ask and answer academic questions tied to your courses."
        action={
          <Button type="button" size="sm">
            <Plus className="size-3.5" />
            Ask a question
          </Button>
        }
      />

      <kit.FilterBar
        kind="questions"
        {...filters}
        onUniversityChange={filters.setUniversityId}
        onCourseChange={filters.setCourseId}
        onDepartmentChange={filters.setDepartmentId}
        onSortChange={filters.setSort}
        onMaterialTypeChange={filters.setMaterialType}
        onUnansweredChange={filters.setUnanswered}
        onReset={filters.reset}
      />

      {questions.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-border px-6 py-10">
          <h3 className="text-base font-semibold text-foreground">
            No questions match these filters
          </h3>
          <p className="max-w-md text-sm text-muted-foreground">
            Try a different course or clear the unanswered filter.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={filters.reset}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <ul
          className="flex max-w-4xl flex-col gap-4"
          data-testid="questions-grid"
        >
          {questions.map((question) => (
            <li key={question.id}>
              <QuestionRow question={question} kit={kit} />
            </li>
          ))}
        </ul>
      )}

      <LoadMore />
    </div>
  )
}

// ---------------------------------------------------------------------------
// 2. Course Materials catalog
// ---------------------------------------------------------------------------

const MATERIAL_TYPE_TONE: Record<string, string> = {
  "Past Exam":
    "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400",
  "Lecture Note":
    "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400",
  Slide: "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-400",
  Assignment:
    "bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-400",
  Textbook: "bg-secondary text-secondary-foreground",
}

export function MaterialsSurface({ kit }: { kit: VariantKit }) {
  const filters = useFilterState("newest")
  const materials = MOCK_MATERIALS.filter((material) => {
    const course = findCourse(material.courseId)
    if (filters.universityId && course?.universityId !== filters.universityId)
      return false
    if (filters.courseId && material.courseId !== filters.courseId) return false
    if (
      filters.materialType !== "All" &&
      material.type !== filters.materialType
    )
      return false
    return true
  })

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Course Materials"
        description="Past exams, lecture notes, slides and more, organised by course."
        action={
          <Button type="button" size="sm">
            <Upload className="size-3.5" />
            Upload material
          </Button>
        }
      />

      <kit.FilterBar
        kind="materials"
        {...filters}
        onUniversityChange={filters.setUniversityId}
        onCourseChange={filters.setCourseId}
        onDepartmentChange={filters.setDepartmentId}
        onSortChange={filters.setSort}
        onMaterialTypeChange={filters.setMaterialType}
        onUnansweredChange={filters.setUnanswered}
        onReset={filters.reset}
      />

      {materials.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-border px-6 py-10">
          <h3 className="text-base font-semibold text-foreground">
            No course materials match these filters
          </h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={filters.reset}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {materials.map((material) => {
            const course = findCourse(material.courseId)
            return (
              <li
                key={material.id}
                className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 shadow-xs"
              >
                <div className="flex h-28 items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground">
                  preview
                </div>
                <h3 className="line-clamp-2 text-sm font-semibold text-foreground">
                  {material.title}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Addis Ababa University · {course?.code}
                </p>
                <div className="mt-auto flex items-center justify-between pt-1">
                  <span
                    className={cn(
                      "rounded-sm px-2 py-0.5 text-[11px] font-medium",
                      MATERIAL_TYPE_TONE[material.type]
                    )}
                  >
                    {material.type}
                  </span>
                  <time
                    className="text-xs text-muted-foreground"
                    dateTime={material.createdAt}
                  >
                    {relativeDate(material.createdAt)}
                  </time>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <LoadMore />
    </div>
  )
}

// ---------------------------------------------------------------------------
// 3. Courses directory
// ---------------------------------------------------------------------------

export function CoursesSurface({ kit }: { kit: VariantKit }) {
  const filters = useFilterState("code-asc")
  const courses = MOCK_COURSES.filter((course) => {
    if (filters.universityId && course.universityId !== filters.universityId)
      return false
    if (filters.departmentId && course.departmentId !== filters.departmentId)
      return false
    return true
  })

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Courses"
        description="Browse the course catalog by university and department."
      />

      <kit.FilterBar
        kind="courses"
        {...filters}
        onUniversityChange={filters.setUniversityId}
        onCourseChange={filters.setCourseId}
        onDepartmentChange={filters.setDepartmentId}
        onSortChange={filters.setSort}
        onMaterialTypeChange={filters.setMaterialType}
        onUnansweredChange={filters.setUnanswered}
        onReset={filters.reset}
      />

      {courses.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-border px-6 py-10">
          <h3 className="text-base font-semibold text-foreground">
            No courses match these filters
          </h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={filters.reset}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.slice(0, 9).map((course) => (
            <li
              key={course.id}
              className="flex flex-col gap-1.5 rounded-xl border border-border bg-card p-4 shadow-xs"
            >
              <Badge
                variant="secondary"
                className="w-fit font-mono text-[11px]"
              >
                {course.code}
              </Badge>
              <h3 className="text-sm font-semibold text-foreground">
                {course.name}
              </h3>
              <p className="text-xs text-muted-foreground">
                Addis Ababa University
              </p>
              <div className="mt-2 flex items-center justify-between border-t border-border/50 pt-2 text-xs text-muted-foreground">
                <span>4 materials</span>
                <span>2 questions</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Pager
        page={1}
        totalPages={Math.max(1, Math.ceil(courses.length / 18))}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// 4. Search results
// ---------------------------------------------------------------------------

type SearchTab = "all" | "course-materials" | "questions" | "courses"

const SEARCH_TABS: Array<{ key: SearchTab; label: string; count: number }> = [
  { key: "all", label: "All", count: 0 },
  {
    key: "course-materials",
    label: "Course Materials",
    count: SEARCH_COUNTS.courseMaterials,
  },
  { key: "questions", label: "Questions", count: SEARCH_COUNTS.questions },
  { key: "courses", label: "Courses", count: SEARCH_COUNTS.courses },
]

export function SearchSurface({ kit }: { kit: VariantKit }) {
  const [tab, setTab] = React.useState<SearchTab>("all")
  const filters = useFilterState("relevance")

  const filterKind: FilterKind | null =
    tab === "course-materials"
      ? "search-materials"
      : tab === "questions"
        ? "search-questions"
        : tab === "courses"
          ? "search-courses"
          : null

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Search results
        </h1>
        <p className="text-sm text-muted-foreground">
          18 results for{" "}
          <span className="font-medium text-foreground">“data structures”</span>
        </p>
      </div>

      <ToggleGroup
        variant="outline"
        size="sm"
        spacing={2}
        value={[tab]}
        onValueChange={(next) => {
          const selected = next[0] as SearchTab | undefined
          if (selected) setTab(selected)
        }}
        className="flex max-w-full flex-wrap"
        aria-label="Result type"
      >
        {SEARCH_TABS.map((item) => (
          <ToggleGroupItem
            key={item.key}
            value={item.key}
            className={ACTIVE_TOGGLE_CLASSES}
          >
            {item.label}
            {item.key !== "all" ? (
              <span className="ml-1 font-mono text-[11px] opacity-70">
                {item.count > 100 ? "100+" : item.count}
              </span>
            ) : null}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {filterKind ? (
        <kit.FilterBar
          kind={filterKind}
          {...filters}
          onUniversityChange={filters.setUniversityId}
          onCourseChange={filters.setCourseId}
          onDepartmentChange={filters.setDepartmentId}
          onSortChange={filters.setSort}
          onMaterialTypeChange={filters.setMaterialType}
          onUnansweredChange={filters.setUnanswered}
          onReset={filters.reset}
        />
      ) : null}

      {tab === "all" || tab === "questions" ? (
        <section className="flex flex-col gap-3">
          {tab === "all" ? (
            <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              Questions
            </h2>
          ) : null}
          <ul className="flex max-w-4xl flex-col gap-4">
            {MOCK_QUESTIONS.slice(0, tab === "all" ? 2 : 4).map((question) => (
              <li key={question.id}>
                <QuestionRow question={question} kit={kit} />
              </li>
            ))}
          </ul>
          {tab === "questions" ? <LoadMore /> : null}
        </section>
      ) : null}

      {tab === "all" || tab === "course-materials" ? (
        <section className="flex flex-col gap-3">
          {tab === "all" ? (
            <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              Course Materials
            </h2>
          ) : null}
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MOCK_MATERIALS.slice(0, tab === "all" ? 3 : 6).map((material) => {
              const course = findCourse(material.courseId)
              return (
                <li
                  key={material.id}
                  className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 shadow-xs"
                >
                  <h3 className="line-clamp-2 text-sm font-semibold text-foreground">
                    {material.title}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Addis Ababa University · {course?.code}
                  </p>
                </li>
              )
            })}
          </ul>
          {tab === "course-materials" ? <LoadMore /> : null}
        </section>
      ) : null}

      {tab === "all" || tab === "courses" ? (
        <section className="flex flex-col gap-3">
          {tab === "all" ? (
            <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              Courses
            </h2>
          ) : null}
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MOCK_COURSES.slice(0, tab === "all" ? 3 : 6).map((course) => (
              <li
                key={course.id}
                className="flex flex-col gap-1.5 rounded-xl border border-border bg-card p-4 shadow-xs"
              >
                <Badge
                  variant="secondary"
                  className="w-fit font-mono text-[11px]"
                >
                  {course.code}
                </Badge>
                <h3 className="text-sm font-semibold text-foreground">
                  {course.name}
                </h3>
              </li>
            ))}
          </ul>
          {tab === "courses" ? <LoadMore /> : null}
        </section>
      ) : null}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Shared Markdown composer (Write / Preview + upload tray)
// ---------------------------------------------------------------------------

function PrototypeMarkdown({ content }: { content: string }) {
  const paragraphs = content.split(/\n{2,}/)
  return (
    <div className="space-y-3 text-sm leading-relaxed text-foreground">
      {paragraphs.map((paragraph, index) => (
        <p key={index}>
          {paragraph.split(/(\$[^$]+\$)/g).map((part, partIndex) =>
            part.startsWith("$") && part.endsWith("$") && part.length > 2 ? (
              <span
                key={partIndex}
                className="rounded bg-muted px-1 font-mono text-[13px] text-foreground"
              >
                {part.slice(1, -1)}
              </span>
            ) : (
              <React.Fragment key={partIndex}>{part}</React.Fragment>
            )
          )}
        </p>
      ))}
    </div>
  )
}

function ComposerToolbarButton({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      title={label}
      aria-label={label}
    >
      {children}
    </Button>
  )
}

export function MarkdownComposer({
  kit,
  initialBody,
  minRows = 8,
  submitLabel = "Post Question",
}: {
  kit: VariantKit
  initialBody: string
  minRows?: number
  submitLabel?: string
}) {
  const [body, setBody] = React.useState(initialBody)
  const [tab, setTab] = React.useState<"write" | "preview">("write")
  const [items, setItems] = React.useState<DraftAttachment[]>([
    {
      id: "draft-1",
      url: MOCK_ATTACHMENTS["att-freebody"]!.url,
      fileName: "free-body-diagram.png",
      fileSize: MOCK_ATTACHMENTS["att-freebody"]!.fileSize,
      altText: MOCK_ATTACHMENTS["att-freebody"]!.altText ?? "",
    },
  ])
  const nextAttachment = React.useRef(1)

  const addAttachment = () => {
    const pool = Object.values(MOCK_ATTACHMENTS)
    const pick = pool[nextAttachment.current % pool.length]!
    nextAttachment.current += 1
    setItems((prev) => {
      if (prev.length >= MAX_ATTACHMENTS) return prev
      return [
        ...prev,
        {
          id: `draft-${nextAttachment.current}-${pick.id}`,
          url: pick.url,
          fileName: `${pick.id}.png`,
          fileSize: pick.fileSize,
          altText: "",
        },
      ]
    })
  }

  return (
    <div
      className="rounded-lg border border-border bg-card p-4 sm:p-6"
      data-testid="markdown-composer"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant={tab === "write" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setTab("write")}
          >
            Write
          </Button>
          <Button
            type="button"
            variant={tab === "preview" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setTab("preview")}
          >
            <Eye className="size-3.5" />
            Preview
          </Button>
        </div>

        {tab === "write" ? (
          <div className="flex flex-wrap items-center gap-0.5">
            <ComposerToolbarButton label="Bold">
              <Bold className="size-3.5" />
            </ComposerToolbarButton>
            <ComposerToolbarButton label="Italic">
              <Italic className="size-3.5" />
            </ComposerToolbarButton>
            <ComposerToolbarButton label="Inline code">
              <Code className="size-3.5" />
            </ComposerToolbarButton>
            <ComposerToolbarButton label="Code block">
              <Terminal className="size-3.5" />
            </ComposerToolbarButton>
            <ComposerToolbarButton label="Bullet list">
              <List className="size-3.5" />
            </ComposerToolbarButton>
            <ComposerToolbarButton label="Inline math">
              <Sigma className="size-3.5" />
            </ComposerToolbarButton>
            <ComposerToolbarButton label="Block math">
              <SquareSigma className="size-3.5" />
            </ComposerToolbarButton>
          </div>
        ) : null}
      </div>

      {tab === "write" ? (
        <div className="mt-4 space-y-3">
          <Textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={minRows}
            placeholder="Write your question using Markdown. Use $...$ for inline math and $$...$$ for display math."
            className="font-mono text-sm"
            data-testid="composer-body-input"
          />
          <p className="text-xs text-muted-foreground">
            Markdown supported · inline math{" "}
            <code className="font-mono">$...$</code> · display math{" "}
            <code className="font-mono">$$...$$</code> · write a literal
            currency <code className="font-mono">\$</code> to stop it rendering
            as math.
          </p>
        </div>
      ) : (
        <div className="mt-4 min-h-32 rounded-md border border-border bg-muted/20 p-4">
          {body.trim() ? (
            <PrototypeMarkdown content={body} />
          ) : (
            <p className="text-sm text-muted-foreground italic">
              Nothing to preview yet.
            </p>
          )}
        </div>
      )}

      <div className="mt-4 space-y-2">
        <p className="text-xs font-semibold text-foreground/80">Attachments</p>
        <kit.UploadTray
          items={items}
          onAdd={addAttachment}
          onRemove={(id) =>
            setItems((prev) => prev.filter((item) => item.id !== id))
          }
          onAltTextChange={(id, altText) =>
            setItems((prev) =>
              prev.map((item) => (item.id === id ? { ...item, altText } : item))
            )
          }
        />
      </div>

      <div className="mt-5 flex justify-end">
        <Button type="button" disabled={!body.trim()}>
          <Send className="size-3.5" />
          {submitLabel}
        </Button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 5. Question detail
// ---------------------------------------------------------------------------

const ANSWER_BODIES = [
  {
    id: "ans-1",
    author: "Yonas Girma",
    createdAt: "2026-12-18T14:20:00.000Z",
    accepted: true,
    body: "Treat the two blocks as one system first. The net driving force is the weight of the hanging block, so $a = \\frac{m_2 g}{m_1 + m_2}$. Then isolate the hanging block to get $T = m_2(g - a)$.",
    attachments: attachmentSet(["att-graph"]),
  },
  {
    id: "ans-2",
    author: "Selam Haile",
    createdAt: "2026-12-19T08:05:00.000Z",
    accepted: false,
    body: "Here is the free-body breakdown for each block — note the tension is the same on both sides of the frictionless pulley.",
    attachments: attachmentSet(["att-table", "att-handwriting"]),
  },
]

export function DetailSurface({ kit }: { kit: VariantKit }) {
  const question = MOCK_QUESTIONS[0]!
  const course = findCourse(question.courseId)!

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <Button type="button" variant="ghost" className="mb-6">
        <ArrowLeft className="size-4" />
        Back to questions
      </Button>

      <article className="flex flex-col gap-5 rounded-xl border border-border bg-card p-6 shadow-xs sm:p-8">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="font-mono text-[11px]">
              {course.code}
            </Badge>
            <span className="text-xs text-muted-foreground">{course.name}</span>
          </div>

          <h1 className="mt-3 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {question.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-4 border-b border-border pb-4 text-xs text-muted-foreground">
            <span>
              Asked by{" "}
              <strong className="text-foreground">{question.authorName}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <time dateTime={question.createdAt}>
              {relativeDate(question.createdAt)}
            </time>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <MessageCircle className="size-3.5" aria-hidden="true" />
              {question.answerCount} answers
            </span>
          </div>

          <div className="mt-6">
            <PrototypeMarkdown content={question.body} />
          </div>

          <kit.Gallery
            attachments={question.attachments}
            fallbackTitle={question.title}
          />
        </div>
      </article>

      <section className="mt-10 space-y-6">
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          {ANSWER_BODIES.length} Answers
        </h2>

        <div className="space-y-4">
          {ANSWER_BODIES.map((answer, index) => (
            <article
              key={answer.id}
              className={cn(
                "rounded-lg border p-5 sm:p-6",
                answer.accepted
                  ? "border-emerald-500/60 bg-emerald-500/5 shadow-xs dark:bg-emerald-950/20"
                  : "bg-card"
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    {answer.author}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    answered {relativeDate(answer.createdAt)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    (#{index + 1})
                  </span>
                </div>
                {answer.accepted ? (
                  <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600">
                    <Check className="size-3" aria-hidden="true" />
                    Accepted Answer
                  </Badge>
                ) : null}
              </div>

              <div className="mt-4">
                <PrototypeMarkdown content={answer.body} />
              </div>

              <kit.Gallery
                attachments={answer.attachments}
                fallbackTitle={`answer by ${answer.author}`}
              />
            </article>
          ))}
        </div>

        <div className="space-y-3 border-t border-border pt-6">
          <h3 className="text-lg font-semibold text-foreground">Your Answer</h3>
          <MarkdownComposer
            kit={kit}
            initialBody=""
            minRows={5}
            submitLabel="Post Answer"
          />
        </div>
      </section>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 6. Ask a question
// ---------------------------------------------------------------------------

export function AskSurface({ kit }: { kit: VariantKit }) {
  const university = useUniversitySearch()
  const [universityId, setUniversityId] = React.useState<string | null>(null)
  const [courseId, setCourseId] = React.useState<string | null>(null)
  const course = useCourseSearch(universityId)

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Ask a Question
        </h1>
        <p className="text-sm text-muted-foreground">
          Post an academic question tied to a course.
        </p>
      </div>

      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="ask-university">University</Label>
            <PrototypeCombobox
              id="ask-university"
              placeholder="Select a university"
              density="field"
              value={universityId}
              query={university.query}
              onQueryChange={university.setQuery}
              options={university.options}
              onChange={(next) => {
                setUniversityId(next)
                setCourseId(null)
              }}
            />
          </div>

          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="ask-course">Course</Label>
            <PrototypeCombobox
              id="ask-course"
              placeholder={
                universityId ? "Select a course" : "Choose a university first"
              }
              density="field"
              value={courseId}
              query={course.query}
              onQueryChange={course.setQuery}
              options={course.options}
              onChange={setCourseId}
              disabled={!universityId}
              loading={course.loading}
              error={course.error}
              onRetry={course.retry}
              hasMore={course.hasMore}
            />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="ask-title">Title</Label>
          <Input
            id="ask-title"
            placeholder="e.g. How do I find the tension in a two-block pulley system?"
            maxLength={200}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label>Body</Label>
          <MarkdownComposer
            kit={kit}
            initialBody="A 4 kg block on a frictionless table is connected by a light string over a frictionless pulley to a hanging 2 kg block. Find the acceleration and the tension in the string."
          />
        </div>
      </div>
    </div>
  )
}
