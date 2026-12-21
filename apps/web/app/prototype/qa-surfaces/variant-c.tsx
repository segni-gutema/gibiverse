/* eslint-disable @next/next/no-img-element */
"use client"

// PROTOTYPE ONLY — Variant C: "Split-rail filter band"
// - Type pills full-width above
// - Left rail: University + Course/Department stacked with inline labels
// - Right rail: sort pills, unanswered toggle, reset (right-aligned, divided)
// - Gallery: 2-col thumbnail grid with captions overlaid on the thumbnails;
//   lightbox adds a bottom thumbnail rail with prev/next
// - Upload tray: card grid (thumbnail + alt input per card + add tile)

import * as React from "react"
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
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
import { cn } from "@gibiverse/ui/lib/utils"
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
  MAX_ATTACHMENTS,
  type FilterBarProps,
  type GalleryProps,
  type UploadTrayProps,
} from "./types"

// ---------------------------------------------------------------------------
// Filter bar
// ---------------------------------------------------------------------------

export function FilterBarC({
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
    <div className="flex flex-col gap-3" data-testid="filter-bar-c">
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

      <div className="grid grid-cols-1 gap-4 rounded-lg border border-border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        {/* Left rail — labelled picker stack */}
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2">
            <label
              htmlFor="c-university"
              className="text-xs font-medium text-muted-foreground"
            >
              University
            </label>
            <PrototypeCombobox
              id="c-university"
              placeholder="All universities"
              value={universityId}
              query={university.query}
              onQueryChange={university.setQuery}
              options={university.options}
              onChange={handleUniversityChange}
              data-testid="c-university"
            />
          </div>

          {isCourses ? (
            <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2">
              <label
                htmlFor="c-department"
                className="text-xs font-medium text-muted-foreground"
              >
                Department
              </label>
              <PrototypeCombobox
                id="c-department"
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
                data-testid="c-department"
              />
            </div>
          ) : (
            <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2">
              <label
                htmlFor="c-course"
                className="text-xs font-medium text-muted-foreground"
              >
                Course
              </label>
              <PrototypeCombobox
                id="c-course"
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
                data-testid="c-course"
              />
            </div>
          )}
        </div>

        {/* Right rail — sort + toggles */}
        <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end sm:gap-2 sm:border-l sm:border-border sm:pl-4">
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

          <div className="flex items-center gap-2">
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
                className="text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="size-3.5" />
                Reset
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Attachment badge (QuestionCard)
// ---------------------------------------------------------------------------

export function AttachmentBadgeC({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground"
      data-testid="attachment-count-badge"
    >
      <ImageIcon className="size-3" aria-hidden="true" />
      {count} {count === 1 ? "image" : "images"}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Gallery + lightbox
// ---------------------------------------------------------------------------

export function GalleryC({ attachments, fallbackTitle }: GalleryProps) {
  const [lightboxIndex, setLightboxIndex] = React.useState<number | null>(null)

  if (attachments.length === 0) return null

  if (attachments.length === 1) {
    const only = attachments[0]!
    return (
      <>
        <figure className="relative mt-6 overflow-hidden rounded-lg border border-border bg-muted/30">
          <button
            type="button"
            onClick={() => setLightboxIndex(0)}
            className="block w-full cursor-zoom-in"
            aria-label="Open attachment 1 in lightbox"
          >
            <img
              src={only.url}
              alt={only.altText ?? fallbackAltText(fallbackTitle, 0)}
              className="mx-auto max-h-[420px] w-full object-contain"
              loading="lazy"
              decoding="async"
            />
          </button>
          {only.altText ? (
            <figcaption className="absolute inset-x-0 bottom-0 bg-foreground/70 px-3 py-1.5 text-[11px] text-background">
              {only.altText}
            </figcaption>
          ) : null}
        </figure>
        <LightboxC
          attachments={attachments}
          fallbackTitle={fallbackTitle}
          index={lightboxIndex}
          onIndexChange={setLightboxIndex}
        />
      </>
    )
  }

  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-2 sm:gap-3">
        {attachments.map((attachment, index) => (
          <button
            key={attachment.id}
            type="button"
            onClick={() => setLightboxIndex(index)}
            className="relative cursor-zoom-in overflow-hidden rounded-lg border border-border bg-muted/30 text-left"
            aria-label={`Open attachment ${index + 1} in lightbox`}
          >
            <img
              src={attachment.url}
              alt={attachment.altText ?? fallbackAltText(fallbackTitle, index)}
              className="aspect-[4/3] w-full object-cover"
              loading="lazy"
              decoding="async"
            />
            {attachment.altText ? (
              <span className="absolute inset-x-0 bottom-0 line-clamp-2 bg-foreground/70 px-2 py-1 text-[11px] text-background">
                {attachment.altText}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <LightboxC
        attachments={attachments}
        fallbackTitle={fallbackTitle}
        index={lightboxIndex}
        onIndexChange={setLightboxIndex}
      />
    </>
  )
}

function LightboxC({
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
    // Capture phase: Base UI's Dialog stops keydown propagation in the bubble
    // phase, so a window bubble listener never receives the arrow keys.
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
      <DialogContent className="max-w-3xl gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogTitle className="sr-only">{fallbackTitle}</DialogTitle>
        <DialogDescription className="sr-only">
          Attachment {index + 1} of {count}
        </DialogDescription>

        <div className="flex items-center justify-center bg-muted">
          <img
            src={current.url}
            alt={current.altText ?? fallbackAltText(fallbackTitle, index)}
            className="max-h-[62vh] w-full object-contain"
          />
        </div>

        <div className="flex items-center gap-3 border-t border-border px-4 py-3">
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

        {count > 1 ? (
          <div className="flex items-center gap-2 border-t border-border bg-muted/40 p-3">
            <button
              type="button"
              onClick={() => onIndexChange((index - 1 + count) % count)}
              className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-background hover:bg-accent"
              aria-label="Previous attachment"
            >
              <ChevronLeft className="size-4" />
            </button>

            <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
              {attachments.map((attachment, thumbIndex) => (
                <button
                  key={attachment.id}
                  type="button"
                  onClick={() => onIndexChange(thumbIndex)}
                  className={cn(
                    "size-12 shrink-0 overflow-hidden rounded-md border-2",
                    thumbIndex === index
                      ? "border-primary"
                      : "border-transparent opacity-70 hover:opacity-100"
                  )}
                  aria-label={`Go to attachment ${thumbIndex + 1}`}
                  aria-current={thumbIndex === index}
                >
                  <img
                    src={attachment.url}
                    alt=""
                    className="size-full object-cover"
                  />
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onIndexChange((index + 1) % count)}
              className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-background hover:bg-accent"
              aria-label="Next attachment"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Composer upload tray
// ---------------------------------------------------------------------------

export function UploadTrayC({
  items,
  onAdd,
  onRemove,
  onAltTextChange,
}: UploadTrayProps) {
  return (
    <div className="flex flex-col gap-2" data-testid="upload-tray-c">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex flex-col gap-1.5 rounded-lg border border-border bg-background p-1.5"
          >
            <div className="relative overflow-hidden rounded-md bg-muted">
              <img
                src={item.url}
                alt=""
                className="aspect-[4/3] w-full object-cover"
              />
              <button
                type="button"
                onClick={() => onRemove(item.id)}
                className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full border border-border bg-background/90 text-foreground hover:bg-background"
                aria-label={`Remove ${item.fileName}`}
              >
                <X className="size-3" />
              </button>
            </div>
            <Input
              value={item.altText}
              onChange={(event) => onAltTextChange(item.id, event.target.value)}
              placeholder="Alt text (optional)"
              maxLength={300}
              className="h-7 px-2 text-[11px]"
              aria-label={`Alt text for ${item.fileName}`}
            />
          </div>
        ))}

        {items.length < MAX_ATTACHMENTS ? (
          <button
            type="button"
            onClick={onAdd}
            className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border text-muted-foreground hover:bg-muted hover:text-foreground"
            data-testid="add-attachment-button"
          >
            <ImagePlus className="size-4" />
            <span className="text-[11px]">Add image</span>
          </button>
        ) : null}
      </div>

      <p className="text-[11px] text-muted-foreground">
        {items.length}/{MAX_ATTACHMENTS} images · PNG, JPEG or WebP · max 5 MB
        each
      </p>
    </div>
  )
}
