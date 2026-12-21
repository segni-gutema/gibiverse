/* eslint-disable @next/next/no-img-element */
"use client"

// PROTOTYPE ONLY — Variant B: "Single inline band"
// - One wrapping row: type/sort pills | University + Course/Department | unanswered | reset
// - No field labels; combobox placeholders carry the meaning
// - Gallery: 2-col thumbnail grid with NO inline captions (alt text surfaces in the
//   lightbox); lightbox uses a bottom caption bar instead of overlaid arrows
// - Upload tray: chip strip with a single alt-text editor for the selected chip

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

export function FilterBarB({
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
    <div
      className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-2"
      data-testid="filter-bar-b"
    >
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

      {isMaterials ? <Divider /> : null}

      <PrototypeCombobox
        id="b-university"
        placeholder="University"
        value={universityId}
        query={university.query}
        onQueryChange={university.setQuery}
        options={university.options}
        onChange={handleUniversityChange}
        className="w-full sm:w-44"
        data-testid="b-university"
      />

      {isCourses ? (
        <PrototypeCombobox
          id="b-department"
          placeholder={universityId ? "Department" : "Select university first"}
          value={departmentId}
          selectedLabel={selectedDepartment?.name ?? null}
          query={deptQuery}
          onQueryChange={setDeptQuery}
          options={departmentOptions}
          onChange={onDepartmentChange}
          disabled={!universityId}
          className="w-full sm:w-48"
          data-testid="b-department"
        />
      ) : (
        <PrototypeCombobox
          id="b-course"
          placeholder={universityId ? "Course" : "Select university first"}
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
          className="w-full sm:w-56"
          data-testid="b-course"
        />
      )}

      <Divider />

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
          <ToggleGroupItem value="unanswered" className={ACTIVE_TOGGLE_CLASSES}>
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
          aria-label="Reset filters"
        >
          <RotateCcw className="size-3.5" />
          <span className="sr-only sm:not-sr-only">Reset</span>
        </Button>
      ) : null}
    </div>
  )
}

function Divider() {
  return (
    <span aria-hidden="true" className="hidden h-5 w-px bg-border sm:block" />
  )
}

// ---------------------------------------------------------------------------
// Attachment badge (QuestionCard)
// ---------------------------------------------------------------------------

export function AttachmentBadgeB({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <span
      className="inline-flex items-center gap-1 text-xs text-muted-foreground"
      data-testid="attachment-count-badge"
    >
      <ImageIcon className="size-3.5" aria-hidden="true" />
      <span>{count}</span>
      <span className="sr-only">attachments</span>
    </span>
  )
}

// ---------------------------------------------------------------------------
// Gallery + lightbox
// ---------------------------------------------------------------------------

export function GalleryB({ attachments, fallbackTitle }: GalleryProps) {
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
            aria-label="Open attachment 1 in lightbox"
          >
            <img
              src={attachments[0]!.url}
              alt={attachments[0]!.altText ?? fallbackAltText(fallbackTitle, 0)}
              className="mx-auto max-h-[420px] w-full object-contain"
              loading="lazy"
              decoding="async"
            />
          </button>
        </figure>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-2 sm:gap-3">
          {attachments.map((attachment, index) => (
            <button
              key={attachment.id}
              type="button"
              onClick={() => setLightboxIndex(index)}
              className="relative cursor-zoom-in overflow-hidden rounded-lg border border-border bg-muted/30"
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
              <span className="absolute right-1.5 bottom-1.5 rounded bg-background/85 px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                {index + 1}
              </span>
            </button>
          ))}
        </div>
      )}

      <LightboxB
        attachments={attachments}
        fallbackTitle={fallbackTitle}
        index={lightboxIndex}
        onIndexChange={setLightboxIndex}
      />
    </>
  )
}

function LightboxB({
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
      <DialogContent className="max-w-5xl gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogTitle className="sr-only">{fallbackTitle}</DialogTitle>
        <DialogDescription className="sr-only">
          Attachment {index + 1} of {count}
        </DialogDescription>

        <div className="flex items-center justify-center bg-muted">
          <img
            src={current.url}
            alt={current.altText ?? fallbackAltText(fallbackTitle, index)}
            className="max-h-[74vh] w-full object-contain"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-border bg-popover p-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onIndexChange((index - 1 + count) % count)}
              disabled={count <= 1}
              className="flex size-8 items-center justify-center rounded-md border border-border hover:bg-accent disabled:opacity-40"
              aria-label="Previous attachment"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => onIndexChange((index + 1) % count)}
              disabled={count <= 1}
              className="flex size-8 items-center justify-center rounded-md border border-border hover:bg-accent disabled:opacity-40"
              aria-label="Next attachment"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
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

export function UploadTrayB({
  items,
  onAdd,
  onRemove,
  onAltTextChange,
}: UploadTrayProps) {
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const selected =
    items.find((item) => item.id === selectedId) ?? items[items.length - 1]

  return (
    <div className="flex flex-col gap-2" data-testid="upload-tray-b">
      <div className="flex flex-wrap items-center gap-2">
        {items.map((item) => {
          const isSelected = selected?.id === item.id
          return (
            <div
              key={item.id}
              className={cn(
                "relative size-20 shrink-0 overflow-hidden rounded-lg border",
                isSelected
                  ? "border-primary ring-2 ring-primary/30"
                  : "border-border"
              )}
            >
              <button
                type="button"
                onClick={() => setSelectedId(item.id)}
                className="block size-full"
                aria-label={`Edit alt text for ${item.fileName}`}
              >
                <img src={item.url} alt="" className="size-full object-cover" />
              </button>
              <button
                type="button"
                onClick={() => onRemove(item.id)}
                className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full border border-border bg-background/90 text-foreground hover:bg-background"
                aria-label={`Remove ${item.fileName}`}
              >
                <X className="size-3" />
              </button>
            </div>
          )
        })}

        {items.length < MAX_ATTACHMENTS ? (
          <button
            type="button"
            onClick={onAdd}
            className="flex size-20 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border text-muted-foreground hover:bg-muted hover:text-foreground"
            data-testid="add-attachment-button"
          >
            <ImagePlus className="size-4" />
            <span className="text-[10px]">Add image</span>
          </button>
        ) : null}
      </div>

      {selected ? (
        <Input
          value={selected.altText}
          onChange={(event) => onAltTextChange(selected.id, event.target.value)}
          placeholder={`Alt text for ${selected.fileName} (optional)`}
          maxLength={300}
          className="h-8 text-xs"
          aria-label={`Alt text for ${selected.fileName}`}
        />
      ) : (
        <p className="text-xs text-muted-foreground">
          Add up to {MAX_ATTACHMENTS} images · PNG, JPEG or WebP · max 5 MB each
        </p>
      )}

      <p className="text-[11px] text-muted-foreground">
        {items.length}/{MAX_ATTACHMENTS} images
        {items.length > 1 ? " · select a thumbnail to edit its alt text" : ""}
      </p>
    </div>
  )
}
