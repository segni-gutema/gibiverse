/* eslint-disable react-hooks/set-state-in-effect -- PROTOTYPE ONLY: the mock
   debounced search hooks intentionally simulate network state transitions. */
"use client"

// PROTOTYPE ONLY — throwaway look-alike of the planned @gibiverse/ui Combobox
// (packages/ui/src/components/combobox.tsx, per #143). Not production-grade:
// no virtualisation, no full ARIA wiring beyond what the layout check needs.

import * as React from "react"
import { Check, ChevronsUpDown, Loader2, X } from "lucide-react"
import { cn } from "@gibiverse/ui/lib/utils"
import {
  courseLabel,
  coursesForUniversity,
  MOCK_COURSES,
  MOCK_UNIVERSITIES,
  type MockCourse,
} from "./mock-data"

export type PrototypeComboboxOption = {
  id: string
  label: string
  /** secondary text, e.g. department name under a course code */
  hint?: string
}

export interface PrototypeComboboxProps {
  id: string
  placeholder: string
  value: string | null
  selectedLabel?: string | null
  query: string
  onQueryChange: (query: string) => void
  options: PrototypeComboboxOption[]
  onChange: (id: string | null) => void
  disabled?: boolean
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  hasMore?: boolean
  clearable?: boolean
  /** compact = toolbar density (h-8); field = form density (h-9) */
  density?: "compact" | "field"
  className?: string
  "data-testid"?: string
}

export function PrototypeCombobox({
  id,
  placeholder,
  value,
  selectedLabel,
  query,
  onQueryChange,
  options,
  onChange,
  disabled = false,
  loading = false,
  error = null,
  onRetry,
  hasMore = false,
  clearable = true,
  density = "compact",
  className,
  "data-testid": testId,
}: PrototypeComboboxProps) {
  const [open, setOpen] = React.useState(false)
  const [activeIndex, setActiveIndex] = React.useState(0)
  const rootRef = React.useRef<HTMLDivElement>(null)
  const inputRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener("pointerdown", handlePointerDown)
    return () => document.removeEventListener("pointerdown", handlePointerDown)
  }, [])

  React.useEffect(() => {
    setActiveIndex(0)
  }, [options])

  const selectedOption = value
    ? options.find((option) => option.id === value)
    : undefined
  const displayValue = open
    ? query
    : (selectedOption?.label ?? selectedLabel ?? "")

  function openList() {
    if (disabled) return
    setOpen(true)
  }

  function closeList() {
    setOpen(false)
    onQueryChange("")
  }

  function selectOption(option: PrototypeComboboxOption) {
    onChange(option.id)
    setOpen(false)
    onQueryChange("")
  }

  function handleClear(event: React.MouseEvent) {
    event.stopPropagation()
    onChange(null)
    onQueryChange("")
    setOpen(false)
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault()
      if (!open) {
        openList()
        return
      }
      if (options.length > 0) {
        setActiveIndex((index) => (index + 1) % options.length)
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      if (options.length > 0) {
        setActiveIndex((index) => (index - 1 + options.length) % options.length)
      }
    } else if (event.key === "Enter") {
      if (open && options[activeIndex]) {
        event.preventDefault()
        selectOption(options[activeIndex])
      }
    } else if (event.key === "Escape") {
      closeList()
      inputRef.current?.blur()
    }
  }

  const heightClass = density === "field" ? "h-9" : "h-8"
  const showClear = clearable && Boolean(value) && !disabled

  return (
    <div
      ref={rootRef}
      className={cn("relative min-w-0", className)}
      data-testid={testId ? `${testId}-root` : undefined}
    >
      <div
        className={cn(
          "flex w-full items-center gap-1.5 rounded-md border border-input bg-background px-2.5 text-sm transition-colors",
          heightClass,
          disabled
            ? "cursor-not-allowed bg-muted/50 text-muted-foreground"
            : "focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/40 hover:bg-accent/40",
          open && !disabled && "border-ring ring-2 ring-ring/40"
        )}
        onClick={() => {
          if (disabled) return
          inputRef.current?.focus()
          openList()
        }}
      >
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-listbox`}
          aria-autocomplete="list"
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={displayValue}
          onFocus={openList}
          onClick={(event) => {
            event.stopPropagation()
            openList()
          }}
          onChange={(event) => {
            onQueryChange(event.target.value)
            setOpen(true)
          }}
          onKeyDown={handleKeyDown}
          className={cn(
            "min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground",
            disabled && "cursor-not-allowed"
          )}
          data-testid={testId}
        />

        {loading ? (
          <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
        ) : null}

        {showClear ? (
          <button
            type="button"
            onClick={handleClear}
            className="flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={`Clear ${placeholder}`}
            data-testid={testId ? `${testId}-clear` : undefined}
          >
            <X className="size-3" />
          </button>
        ) : (
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground/70" />
        )}
      </div>

      {open && !disabled ? (
        <div
          id={`${id}-listbox`}
          role="listbox"
          className="absolute top-full left-0 z-40 mt-1 w-full min-w-[15rem] rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg"
          data-testid={testId ? `${testId}-listbox` : undefined}
        >
          {loading && options.length === 0 ? (
            <div className="flex items-center gap-2 px-2 py-2 text-sm text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              <span>Loading…</span>
            </div>
          ) : error ? (
            <div className="flex flex-col items-start gap-1.5 px-2 py-2 text-sm">
              <span className="text-destructive">{error}</span>
              {onRetry ? (
                <button
                  type="button"
                  onClick={onRetry}
                  className="text-xs font-medium text-primary underline underline-offset-2"
                >
                  Try again
                </button>
              ) : null}
            </div>
          ) : options.length === 0 ? (
            <div className="px-2 py-2 text-sm text-muted-foreground">
              No courses found
            </div>
          ) : (
            <ul className="max-h-64 overflow-y-auto">
              {options.map((option, index) => {
                const isSelected = option.id === value
                const isActive = index === activeIndex
                return (
                  <li key={option.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => selectOption(option)}
                      className={cn(
                        "flex w-full items-start justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm",
                        isActive && "bg-accent text-accent-foreground"
                      )}
                      data-testid={
                        testId ? `${testId}-option-${option.id}` : undefined
                      }
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {option.label}
                        </span>
                        {option.hint ? (
                          <span className="block truncate text-xs text-muted-foreground">
                            {option.hint}
                          </span>
                        ) : null}
                      </span>
                      {isSelected ? (
                        <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                      ) : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}

          {hasMore && !loading && !error ? (
            <p className="mt-1 border-t border-border px-2 pt-1.5 pb-1 text-[11px] text-muted-foreground">
              Showing first 20 matches — keep typing to narrow
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Prototype "server" hooks: fake the #143 hybrid search contract over mock data

export function useUniversitySearch() {
  const [query, setQuery] = React.useState("")
  const options = React.useMemo(
    () =>
      MOCK_UNIVERSITIES.filter((university) =>
        university.name.toLowerCase().includes(query.trim().toLowerCase())
      ).map((university) => ({ id: university.id, label: university.name })),
    [query]
  )
  return { query, setQuery, options }
}

/** Simulates the 200ms-debounced, server-backed GET /api/courses?q= contract. */
export function useCourseSearch(universityId: string | null) {
  const [query, setQuery] = React.useState("")
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [retryToken, setRetryToken] = React.useState(0)

  const normalized = query.trim().toLowerCase()

  const { options, hasMore, total } = React.useMemo(() => {
    const pool = coursesForUniversity(universityId)
    const matched = normalized
      ? pool.filter(
          (course) =>
            course.code.toLowerCase().includes(normalized) ||
            course.name.toLowerCase().includes(normalized)
        )
      : pool
    const sorted = [...matched].sort((a, b) => a.code.localeCompare(b.code))
    return {
      total: sorted.length,
      hasMore: sorted.length > 20,
      options: sorted.slice(0, 20).map((course: MockCourse) => ({
        id: course.id,
        label: courseLabel(course),
        hint: undefined,
      })),
    }
  }, [normalized, universityId])

  React.useEffect(() => {
    if (!universityId) return
    setLoading(true)
    setError(null)
    const timer = window.setTimeout(() => {
      // Prototype-only: make the network failure state reachable for review.
      if (normalized === "boom") {
        setError("Could not load courses.")
        setLoading(false)
        return
      }
      setLoading(false)
    }, 260)
    return () => window.clearTimeout(timer)
  }, [normalized, universityId, retryToken])

  return {
    query,
    setQuery,
    options,
    loading,
    error,
    hasMore,
    total,
    retry: () => setRetryToken((token) => token + 1),
  }
}

export { MOCK_COURSES }
