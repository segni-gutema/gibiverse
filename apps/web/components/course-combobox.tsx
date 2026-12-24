"use client"

import * as React from "react"
import { BookOpen } from "lucide-react"
import { client } from "@gibiverse/api-client"
import type { CourseSummary } from "@gibiverse/shared/types"
import {
  Combobox,
  type ComboboxOption,
} from "@gibiverse/ui/components/combobox"
import { Label } from "@gibiverse/ui/components/label"
import { cn } from "@gibiverse/ui/lib/utils"

const COURSE_PAGE_SIZE = 20
const DEBOUNCE_MS = 200
const CACHE_TTL_MS = 30_000

type CourseCacheEntry = {
  expiresAt: number
  options: ComboboxOption[]
  hasMore: boolean
}

const responseCache = new Map<string, CourseCacheEntry>()
const courseLabelCache = new Map<string, string>()
const hydrationInFlight = new Map<string, Promise<string | null>>()
const hydrationAttempted = new Set<string>()

function cacheKey(
  universityId: string,
  departmentId: string | null | undefined,
  query: string
): string {
  return `${universityId}|${departmentId ?? ""}|${query.trim().toLowerCase()}`
}

function labelForCourse(course: Pick<CourseSummary, "code" | "name">): string {
  return `${course.code} — ${course.name}`
}

function hydrateCourseLabel(courseId: string): Promise<string | null> {
  const cached = courseLabelCache.get(courseId)
  if (cached) return Promise.resolve(cached)

  const inFlight = hydrationInFlight.get(courseId)
  if (inFlight) return inFlight

  if (hydrationAttempted.has(courseId)) return Promise.resolve(null)
  hydrationAttempted.add(courseId)

  const promise = client.api.courses[":id"]
    .$get({ param: { id: courseId } })
    .then(async (res) => {
      if (!res.ok) return null
      const data = (await res.json()) as CourseSummary
      const label = labelForCourse(data)
      courseLabelCache.set(courseId, label)
      return label
    })
    .catch(() => null)
    .finally(() => {
      hydrationInFlight.delete(courseId)
    })

  hydrationInFlight.set(courseId, promise)
  return promise
}

export type CourseComboboxProps = {
  universityId: string | null
  departmentId?: string | null
  value: string | null
  onChange: (value: string | null) => void
  /** Optional pre-resolved label for the selected course. */
  selectedLabel?: string | null
  id?: string
  label?: string
  placeholder?: string
  disabled?: boolean
  className?: string
  testId?: string
}

export function CourseCombobox({
  universityId,
  departmentId = null,
  value,
  onChange,
  selectedLabel: selectedLabelProp,
  id,
  label = "Course",
  placeholder,
  disabled = false,
  className,
  testId = "course-combobox",
}: CourseComboboxProps) {
  const generatedId = React.useId()
  const inputId = id ?? generatedId

  const [query, setQuery] = React.useState("")
  const [open, setOpen] = React.useState(false)
  const [options, setOptions] = React.useState<ComboboxOption[]>([])
  const [hasMore, setHasMore] = React.useState(false)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [retryNonce, setRetryNonce] = React.useState(0)
  const [labelVersion, setLabelVersion] = React.useState(0)

  const isDisabled = disabled || !universityId

  // Reset query/results when the scoping university or department changes.
  const scopeKey = `${universityId ?? ""}|${departmentId ?? ""}`
  const previousScopeRef = React.useRef(scopeKey)
  React.useEffect(() => {
    if (previousScopeRef.current === scopeKey) return
    previousScopeRef.current = scopeKey
    setQuery("")
    setOptions([])
    setHasMore(false)
    setError(null)
    setLoading(false)
  }, [scopeKey])

  // Clear any selected Course when its scoping University changes or clears.
  const previousUniversityIdRef = React.useRef(universityId)
  React.useEffect(() => {
    if (previousUniversityIdRef.current === universityId) return
    previousUniversityIdRef.current = universityId
    if (value) onChange(null)
  }, [universityId, value, onChange])

  // One-shot label hydration for pre-selected URL Courses.
  React.useEffect(() => {
    if (!value) return
    if (courseLabelCache.has(value)) return
    let active = true
    void hydrateCourseLabel(value).then((label) => {
      if (active && label) {
        setLabelVersion((version) => version + 1)
      }
    })
    return () => {
      active = false
    }
  }, [value])

  // Debounced, abortable server-backed Course search.
  React.useEffect(() => {
    if (!open || !universityId) {
      return
    }

    const trimmedQuery = query.trim()
    const key = cacheKey(universityId, departmentId, trimmedQuery)
    const controller = new AbortController()
    let requestTimeout: number | null = null

    const startTimeout = window.setTimeout(() => {
      const cached = responseCache.get(key)
      if (cached && cached.expiresAt > Date.now()) {
        setOptions(cached.options)
        setHasMore(cached.hasMore)
        setLoading(false)
        setError(null)
        return
      }
      if (cached) responseCache.delete(key)

      setLoading(true)
      setError(null)
      requestTimeout = window.setTimeout(() => {
        client.api.courses
          .$get(
            {
              query: {
                q: trimmedQuery || undefined,
                universityId,
                departmentId: departmentId || undefined,
                pageSize: String(COURSE_PAGE_SIZE),
              },
            },
            { init: { signal: controller.signal } }
          )
          .then(async (res) => {
            if (!res.ok) {
              throw new Error("Could not load courses")
            }
            const data = await res.json()
            if (controller.signal.aborted) return
            const nextOptions: ComboboxOption[] = data.items.map((course) => {
              const label = labelForCourse(course)
              courseLabelCache.set(course.id, label)
              return {
                value: course.id,
                label,
              }
            })
            responseCache.set(key, {
              expiresAt: Date.now() + CACHE_TTL_MS,
              options: nextOptions,
              hasMore: data.hasMore,
            })
            setOptions(nextOptions)
            setHasMore(data.hasMore)
            setLoading(false)
          })
          .catch((err) => {
            if (controller.signal.aborted) return
            if (err instanceof DOMException && err.name === "AbortError") return
            setOptions([])
            setHasMore(false)
            setLoading(false)
            setError("Could not load courses.")
          })
      }, DEBOUNCE_MS)
    }, 0)

    return () => {
      window.clearTimeout(startTimeout)
      if (requestTimeout !== null) window.clearTimeout(requestTimeout)
      controller.abort()
    }
  }, [open, universityId, departmentId, query, retryNonce])

  const selectedLabel = React.useMemo(() => {
    // Referencing labelVersion re-evaluates when hydration completes.
    void labelVersion
    if (!value) return null
    return (
      courseLabelCache.get(value) ??
      selectedLabelProp ??
      options.find((option) => option.value === value)?.label ??
      null
    )
  }, [value, selectedLabelProp, options, labelVersion])

  function handleRetry() {
    if (!universityId) return
    const key = cacheKey(universityId, departmentId, query)
    responseCache.delete(key)
    setRetryNonce((nonce) => nonce + 1)
  }

  return (
    <div
      className={cn("flex min-w-0 flex-col gap-1.5 sm:w-64", className)}
      data-testid={`${testId}-field`}
    >
      <Label
        htmlFor={inputId}
        className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80"
      >
        <BookOpen className="size-3.5 text-primary" />
        <span>{label}</span>
      </Label>
      <Combobox
        id={inputId}
        options={options}
        value={value}
        onValueChange={onChange}
        selectedLabel={selectedLabel}
        query={query}
        onQueryChange={setQuery}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen)
          if (nextOpen && universityId) {
            setLoading(true)
            setError(null)
          } else {
            setLoading(false)
          }
        }}
        placeholder={
          placeholder ??
          (isDisabled ? "Choose a university first" : "Search courses…")
        }
        disabled={isDisabled}
        loading={loading}
        error={error}
        onRetry={handleRetry}
        hasMore={hasMore}
        loadingMessage="Loading courses…"
        emptyMessage="No courses found"
        truncationMessage="Showing first 20 matches — keep typing to narrow"
        aria-label={label}
        data-testid={testId}
      />
    </div>
  )
}
