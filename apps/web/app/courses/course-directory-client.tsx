"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  Search,
  SlidersHorizontal,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
} from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import { Input } from "@gibiverse/ui/components/input"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gibiverse/ui/components/toggle-group"
import { CourseCard } from "@/components/course-card"
import { UniversityCombobox } from "@/components/university-combobox"
import { DepartmentCombobox } from "@/components/department-combobox"
import { ACTIVE_TOGGLE_CLASSES } from "@/lib/toggle-styles"
import type {
  CourseSummary,
  Department,
  University,
} from "@gibiverse/shared/types"
import {
  buildCourseDirectoryUrl,
  buildPageWindow,
  type CourseDirectoryFilters,
  type CourseSortOption,
} from "./presentation"

const SORT_OPTIONS: { value: CourseSortOption; label: string }[] = [
  { value: "code-asc", label: "Code A–Z" },
  { value: "materials-desc", label: "Most Materials" },
  { value: "qa-desc", label: "Most Q&A" },
]

const SORT_OPTIONS_WITH_RELEVANCE: {
  value: CourseSortOption
  label: string
}[] = [{ value: "relevance", label: "Relevance" }, ...SORT_OPTIONS]

const EMPTY_PAGE = {
  items: [] as CourseSummary[],
  page: 1,
  pageSize: 18,
  total: 0,
  totalPages: 1,
  hasMore: false,
}

export function CourseDirectoryClient({
  universities = [],
  departments = [],
  initialPage = EMPTY_PAGE,
  initialFilters,
}: {
  universities?: University[]
  departments?: Department[]
  initialPage?: typeof EMPTY_PAGE
  initialFilters: CourseDirectoryFilters
}) {
  const router = useRouter()
  const [filters, setFilters] =
    React.useState<CourseDirectoryFilters>(initialFilters)
  const [searchInput, setSearchInput] = React.useState(initialFilters.q)

  const [previousInitialFilters, setPreviousInitialFilters] =
    React.useState(initialFilters)
  if (previousInitialFilters !== initialFilters) {
    setPreviousInitialFilters(initialFilters)
    setFilters(initialFilters)
    setSearchInput(initialFilters.q)
  }

  const navigate = React.useCallback(
    (next: CourseDirectoryFilters) => {
      setFilters(next)
      router.push(buildCourseDirectoryUrl(next), { scroll: false })
    },
    [router]
  )

  // Debounced free-text Course search; any query change resets to page 1.
  React.useEffect(() => {
    const nextQuery = searchInput.trim()
    if (nextQuery === filters.q.trim()) return
    const timeout = window.setTimeout(() => {
      const hadQuery = filters.q.trim().length > 0
      let nextSort = filters.sort
      if (nextQuery && !hadQuery && nextSort === "code-asc") {
        nextSort = "relevance"
      } else if (!nextQuery && nextSort === "relevance") {
        nextSort = "code-asc"
      }
      navigate({
        ...filters,
        q: searchInput,
        sort: nextSort,
        page: 1,
      })
    }, 250)
    return () => window.clearTimeout(timeout)
  }, [searchInput, filters, navigate])

  const hasActiveFilters = Boolean(
    filters.q.trim() ||
    filters.universityId ||
    filters.departmentId ||
    filters.sort !== "code-asc" ||
    filters.page > 1
  )

  function resetFilters() {
    setSearchInput("")
    navigate({
      q: "",
      universityId: null,
      departmentId: null,
      sort: "code-asc",
      page: 1,
    })
  }

  const pages = buildPageWindow(initialPage.page, initialPage.totalPages)
  const visibleSortOptions =
    filters.q.trim() || filters.sort === "relevance"
      ? SORT_OPTIONS_WITH_RELEVANCE
      : SORT_OPTIONS

  return (
    <div className="flex flex-col gap-6">
      <section
        className="flex flex-col gap-3"
        role="search"
        aria-label="Filter courses"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search courses…"
              aria-label="Search courses"
              className="h-8 pr-3 pl-8 text-sm"
              data-testid="course-search-input"
            />
          </div>

          <ToggleGroup
            variant="outline"
            size="sm"
            spacing={2}
            value={[filters.sort]}
            onValueChange={(next) => {
              const selected = next[0] as CourseSortOption | undefined
              const match = SORT_OPTIONS_WITH_RELEVANCE.find(
                (option) => option.value === selected
              )
              if (!match) return
              navigate({ ...filters, sort: match.value, page: 1 })
            }}
            className="flex flex-wrap"
            aria-label="Sort courses"
            data-testid="sort-select"
          >
            {visibleSortOptions.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                aria-label={option.label}
                className={ACTIVE_TOGGLE_CLASSES}
              >
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={resetFilters}
            data-testid="reset-filters-button"
          >
            <RotateCcw data-icon="inline-start" />
            Reset
          </Button>
        </div>

        <div className="flex flex-wrap items-end gap-2.5 rounded-lg border border-border bg-muted/30 p-2.5">
          <UniversityCombobox
            universities={universities}
            value={filters.universityId}
            onChange={(nextUniversityId) =>
              navigate({
                ...filters,
                universityId: nextUniversityId,
                departmentId: null,
                page: 1,
              })
            }
          />
          <DepartmentCombobox
            departments={departments}
            universityId={filters.universityId}
            value={filters.departmentId}
            onChange={(nextDepartmentId) =>
              navigate({
                ...filters,
                departmentId: nextDepartmentId,
                page: 1,
              })
            }
          />
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <GraduationCap className="size-3.5 text-primary" />
        <span>
          Showing{" "}
          <strong className="font-semibold text-foreground">
            {initialPage.items.length}
          </strong>{" "}
          of{" "}
          <strong className="font-semibold text-foreground">
            {initialPage.total}
          </strong>{" "}
          {initialPage.total === 1 ? "course" : "courses"}
        </span>
      </div>

      {initialPage.items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-16 text-center">
          <SlidersHorizontal className="mb-3 size-10 text-muted-foreground/60" />
          <h3 className="text-base font-semibold text-foreground">
            {hasActiveFilters ? "No courses found" : "No courses available"}
          </h3>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {hasActiveFilters
              ? "No courses match the active filters. Try resetting the filters or choosing another university or department."
              : "No courses have been seeded or created yet."}
          </p>
          {hasActiveFilters ? (
            <Button
              variant="outline"
              size="sm"
              onClick={resetFilters}
              className="mt-4"
            >
              Clear all filters
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {initialPage.items.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </div>
      )}

      {initialPage.totalPages > 1 ? (
        <nav
          aria-label="Course Directory pagination"
          data-testid="courses-pagination"
          className="flex flex-wrap items-center justify-center gap-2"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={initialPage.page <= 1}
            onClick={() => navigate({ ...filters, page: initialPage.page - 1 })}
            data-testid="courses-pagination-prev"
          >
            <ChevronLeft data-icon="inline-start" />
            Prev
          </Button>
          {pages.map((pageNumber) => (
            <Button
              key={pageNumber}
              type="button"
              variant={pageNumber === initialPage.page ? "default" : "outline"}
              size="sm"
              aria-current={
                pageNumber === initialPage.page ? "page" : undefined
              }
              onClick={() => navigate({ ...filters, page: pageNumber })}
              data-testid={`courses-pagination-page-${pageNumber}`}
            >
              {pageNumber}
            </Button>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!initialPage.hasMore}
            onClick={() => navigate({ ...filters, page: initialPage.page + 1 })}
            data-testid="courses-pagination-next"
          >
            Next
            <ChevronRight data-icon="inline-end" />
          </Button>
        </nav>
      ) : null}
    </div>
  )
}
