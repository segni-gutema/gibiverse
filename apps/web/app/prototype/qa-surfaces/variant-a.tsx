/* eslint-disable @next/next/no-img-element */
"use client"

// PROTOTYPE ONLY — Variant A: "Labelled two-tier toolbar"
// - Row 1: sort / type pills + unanswered toggle + reset
// - Row 2: compact labelled University + Course/Department comboboxes in a muted panel
// - Gallery: captioned 2-column grid; lightbox with overlaid side arrows
// - Upload tray: borrowed from Variant B (chip strip + one alt-text field) per the
//   #147 review — the A-kit uses UploadTrayB below in page.tsx

import * as React from "react"
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  BookOpen,
  Image as ImageIcon,
  ImagePlus,
  RotateCcw,
  X,
} from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import { Input } from "@gibiverse/ui/components/input"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gibiverse/ui/components/toggle-group"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@gibiverse/ui/components/dialog"
import { ACTIVE_TOGGLE_CLASSES } from "@/lib/toggle-styles"
import {
  PrototypeCombobox,
  useCourseSearch,
  useUniversitySearch,
} from "./combobox"
import {
  COURSE_SORTS,
  departmentsForUniversity,
  MATERIAL_SORTS,
  MATERIAL_TYPES,
  MOCK_DEPARTMENTS,
  QUESTION_SORTS,
} from "./mock-data"
import {
  fallbackAltText,
  formatBytes,
  MAX_ATTACHMENTS,
  type FilterBarProps,
  type GalleryProps,
  type UploadTrayProps,
} from "./types"

// ---------------------------------------------------------------------------
// Filter bar
// ---------------------------------------------------------------------------

export function FilterBarA({
  kind,
  universityId,
  courseId,
  departmentId,
  onUniversityChange,
  onCourseChange,
  onDepartmentChange,
  sort,
  onSortChange,
  materialType,
  onMaterialTypeChange,
  unanswered,
  onUnansweredChange,
  onReset,
  hasActiveFilters,
}: FilterBarProps) {
  const isCourses = kind === "courses" || kind === "search-courses"
  const isMaterials = kind === "materials" || kind === "search-materials"
  const isQuestions = kind === "questions" || kind === "search-questions"

  const university = useUniversitySearch()
  const course = useCourseSearch(universityId)
  const [deptQuery, setDeptQuery] = React.useState("")

  const departmentOptions = React.useMemo(() => {
    const normalized = deptQuery.trim().toLowerCase()
    return departmentsForUniversity(universityId)
      .filter((dept) => dept.name.toLowerCase().includes(normalized))
      .map((dept) => ({ id: dept.id, label: dept.name }))
  }, [deptQuery, universityId])

  const selectedDepartment = MOCK_DEPARTMENTS.find(
    (dept) => dept.id === departmentId
  )

  const handleUniversityChange = (next: string | null) => {
    onUniversityChange(next)
    onCourseChange(null)
    onDepartmentChange(null)
    setDeptQuery("")
  }

  const sortOptions = isCourses
    ? COURSE_SORTS
    : isMaterials
      ? MATERIAL_SORTS
      : QUESTION_SORTS

  return (
    <div className="flex flex-col gap-3" data-testid="filter-bar-a">
      {/* Tier 1 — control pills */}
      <div className="flex flex-wrap items-center gap-2">
        {isMaterials ? (
          <ToggleGroup
            variant="outline"
            size="sm"
            spacing={2}
            value={[materialType]}
            onValueChange={(next) => {
              const selected = next[0]
              if (selected) onMaterialTypeChange(selected)
            }}
            className="flex max-w-full flex-wrap"
            aria-label="Course Material type"
          >
            {MATERIAL_TYPES.map((type) => (
              <ToggleGroupItem
                key={type}
                value={type}
                className={ACTIVE_TOGGLE_CLASSES}
              >
                {type}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null}

        <ToggleGroup
          variant="outline"
          size="sm"
          spacing={2}
          value={[sort]}
          onValueChange={(next) => {
            const selected = next[0]
            if (selected) onSortChange(selected)
          }}
          className="flex max-w-full flex-wrap"
          aria-label="Sort"
        >
          {sortOptions.map((option) => (
            <ToggleGroupItem
              key={option.value}
              value={option.value}
              className={ACTIVE_TOGGLE_CLASSES}
            >
              {option.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {isQuestions ? (
          <ToggleGroup
            variant="outline"
            size="sm"
            spacing={2}
            value={unanswered ? ["unanswered"] : []}
            onValueChange={(next) => onUnansweredChange(next.length > 0)}
            aria-label="Unanswered only"
          >
            <ToggleGroupItem
              value="unanswered"
              className={ACTIVE_TOGGLE_CLASSES}
            >
              Unanswered
            </ToggleGroupItem>
          </ToggleGroup>
        ) : null}

        {hasActiveFilters ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReset}
            className="ml-auto text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="size-3.5" />
            Reset
          </Button>
        ) : null}
      </div>

      {/* Tier 2 — labelled academic pickers */}
      <div className="rounded-lg border border-border bg-muted/30 p-2.5">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="flex w-full min-w-0 flex-col gap-1.5 sm:w-64">
            <label
              htmlFor="a-university"
              className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80"
            >
              <GraduationCap className="size-3.5 text-primary" />
              <span>University</span>
            </label>
            <PrototypeCombobox
              id="a-university"
              placeholder="All universities"
              value={universityId}
              query={university.query}
              onQueryChange={university.setQuery}
              options={university.options}
              onChange={handleUniversityChange}
              data-testid="a-university"
            />
          </div>

          {isCourses ? (
            <div className="flex w-full min-w-0 flex-col gap-1.5 sm:w-64">
              <label
                htmlFor="a-department"
                className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80"
              >
                <BookOpen className="size-3.5 text-primary" />
                <span>Department</span>
              </label>
              <PrototypeCombobox
                id="a-department"
                placeholder={
                  universityId ? "All departments" : "Select a university first"
                }
                value={departmentId}
                selectedLabel={selectedDepartment?.name ?? null}
                query={deptQuery}
                onQueryChange={setDeptQuery}
                options={departmentOptions}
                onChange={onDepartmentChange}
                disabled={!universityId}
                data-testid="a-department"
              />
            </div>
          ) : (
            <div className="flex w-full min-w-0 flex-col gap-1.5 sm:w-64">
              <label
                htmlFor="a-course"
                className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80"
              >
                <BookOpen className="size-3.5 text-primary" />
                <span>Course</span>
              </label>
              <PrototypeCombobox
                id="a-course"
                placeholder={
                  universityId ? "All courses" : "Select a university first"
                }
                value={courseId}
                query={course.query}
                onQueryChange={course.setQuery}
                options={course.options}
                onChange={onCourseChange}
                disabled={!universityId}
                loading={course.loading}
                error={course.error}
                onRetry={course.retry}
                hasMore={course.hasMore}
                data-testid="a-course"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Attachment badge (QuestionCard)
// ---------------------------------------------------------------------------

export function AttachmentBadgeA({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground"
      data-testid="attachment-count-badge"
    >
      <ImageIcon className="size-3.5" aria-hidden="true" />
      {count}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Gallery + lightbox
// ---------------------------------------------------------------------------

export function GalleryA({ attachments, fallbackTitle }: GalleryProps) {
  const [lightboxIndex, setLightboxIndex] = React.useState<number | null>(null)

  if (attachments.length === 0) return null

  return (
    <>
      {attachments.length === 1 ? (
        <figure className="mt-6 overflow-hidden rounded-lg border border-border bg-muted/30">
          <button
            type="button"
            onClick={() => setLightboxIndex(0)}
            className="block w-full cursor-zoom-in"
            aria-label="Open attachment in lightbox"
          >
            <img
              src={attachments[0]!.url}
              alt={attachments[0]!.altText ?? fallbackAltText(fallbackTitle, 0)}
              className="mx-auto max-h-[420px] w-full object-contain"
              loading="lazy"
              decoding="async"
            />
          </button>
          {attachments[0]!.altText ? (
            <figcaption className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
              {attachments[0]!.altText}
            </figcaption>
          ) : null}
        </figure>
      ) : (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {attachments.map((attachment, index) => (
            <figure
              key={attachment.id}
              className="overflow-hidden rounded-lg border border-border bg-muted/30"
            >
              <button
                type="button"
                onClick={() => setLightboxIndex(index)}
                className="block w-full cursor-zoom-in"
                aria-label={`Open attachment ${index + 1} in lightbox`}
              >
                <img
                  src={attachment.url}
                  alt={
                    attachment.altText ?? fallbackAltText(fallbackTitle, index)
                  }
                  className="aspect-[4/3] w-full object-cover"
                  loading="lazy"
                  decoding="async"
                />
              </button>
              <figcaption className="truncate border-t border-border px-3 py-2 text-xs text-muted-foreground">
                {attachment.altText ?? (
                  <span className="italic">No alt text</span>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      <LightboxA
        attachments={attachments}
        fallbackTitle={fallbackTitle}
        index={lightboxIndex}
        onIndexChange={setLightboxIndex}
      />
    </>
  )
}

function LightboxA({
  attachments,
  fallbackTitle,
  index,
  onIndexChange,
}: GalleryProps & {
  index: number | null
  onIndexChange: (index: number | null) => void
}) {
  const open = index !== null
  const count = attachments.length

  React.useEffect(() => {
    if (!open) return
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA")
      ) {
        return
      }
      if (event.key === "ArrowLeft" && index !== null) {
        onIndexChange((index - 1 + count) % count)
      } else if (event.key === "ArrowRight" && index !== null) {
        onIndexChange((index + 1) % count)
      }
    }
    window.addEventListener("keydown", handleKeyDown, true)
    return () => window.removeEventListener("keydown", handleKeyDown, true)
  }, [count, index, onIndexChange, open])

  if (index === null) return null
  const current = attachments[index]!

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onIndexChange(null)
      }}
    >
      <DialogContent className="max-w-4xl gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogTitle className="sr-only">{fallbackTitle}</DialogTitle>
        <DialogDescription className="sr-only">
          Attachment {index + 1} of {count}
        </DialogDescription>
        <div className="relative flex items-center justify-center bg-muted">
          <img
            src={current.url}
            alt={current.altText ?? fallbackAltText(fallbackTitle, index)}
            className="max-h-[70vh] w-full object-contain"
          />
          {count > 1 ? (
            <>
              <button
                type="button"
                onClick={() => onIndexChange((index - 1 + count) % count)}
                className="absolute top-1/2 left-3 flex size-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-sm hover:bg-background"
                aria-label="Previous attachment"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => onIndexChange((index + 1) % count)}
                className="absolute top-1/2 right-3 flex size-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-sm hover:bg-background"
                aria-label="Next attachment"
              >
                <ChevronRight className="size-4" />
              </button>
            </>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4">
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">
            {current.altText ?? (
              <span className="italic">No alt text provided</span>
            )}
          </p>
          <span className="font-mono text-xs text-muted-foreground">
            {index + 1} / {count}
          </span>
          <a
            href={current.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary underline underline-offset-2"
          >
            <ExternalLink className="size-3.5" />
            Open original
          </a>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Composer upload tray
// ---------------------------------------------------------------------------

export function UploadTrayA({
  items,
  onAdd,
  onRemove,
  onAltTextChange,
}: UploadTrayProps) {
  return (
    <div className="flex flex-col gap-2" data-testid="upload-tray-a">
      {items.map((item) => (
        <div
          key={item.id}
          className="flex items-start gap-3 rounded-lg border border-border bg-background p-2"
        >
          <img
            src={item.url}
            alt=""
            className="size-16 shrink-0 rounded-md object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-medium text-foreground">
                {item.fileName}
              </span>
              <span className="shrink-0 text-[11px] text-muted-foreground">
                {formatBytes(item.fileSize)}
              </span>
            </div>
            <Input
              value={item.altText}
              onChange={(event) => onAltTextChange(item.id, event.target.value)}
              placeholder="Describe this image for screen readers (optional)"
              maxLength={300}
              className="mt-1.5 h-8 text-xs"
              aria-label={`Alt text for ${item.fileName}`}
            />
          </div>
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={`Remove ${item.fileName}`}
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onAdd}
          disabled={items.length >= MAX_ATTACHMENTS}
          data-testid="add-attachment-button"
        >
          <ImagePlus className="size-3.5" />
          Add image
        </Button>
        <span className="text-xs text-muted-foreground">
          {items.length}/{MAX_ATTACHMENTS} images · PNG, JPEG or WebP · max 5 MB
          each
        </span>
      </div>
    </div>
  )
}
