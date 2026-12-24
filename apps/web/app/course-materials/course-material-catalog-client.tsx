"use client"

import * as React from "react"
import { RotateCcw, Search } from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gibiverse/ui/components/toggle-group"
import { client } from "@gibiverse/api-client"
import {
  courseMaterialTypeOptions,
  courseMaterialTypePillLabels,
  type CourseMaterialSort,
  type University,
} from "@gibiverse/shared/types"
import { ACTIVE_TOGGLE_CLASSES } from "@/lib/toggle-styles"
import { useKeysetCatalog } from "@/hooks/use-keyset-catalog"
import { CourseMaterialCard } from "@/components/course-material-card"
import { UniversityCombobox } from "@/components/university-combobox"
import { CourseCombobox } from "@/components/course-combobox"
import {
  catalogEmptyState,
  courseMaterialFiltersToSearchParams,
  isDefaultCourseMaterialFilters,
  type CatalogCourseMaterial,
  type CourseMaterialFilters,
} from "./presentation"

const ALL_TYPE_KEY = "__all_types__"

const SORT_OPTIONS: { value: CourseMaterialSort; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
]

const DEFAULT_FILTERS: CourseMaterialFilters = {
  courseMaterialType: null,
  universityId: null,
  departmentId: null,
  courseId: null,
  sort: "newest",
}

export function CourseMaterialCatalogClient({
  universities,
  initialCourseMaterials,
  initialNextCursor = null,
  initialHasMore = false,
  initialFilters = DEFAULT_FILTERS,
}: {
  universities: University[]
  initialCourseMaterials: CatalogCourseMaterial[]
  initialNextCursor?: string | null
  initialHasMore?: boolean
  initialFilters?: CourseMaterialFilters
}) {
  const {
    items: courseMaterials,
    hasMore,
    isLoading,
    isLoadingMore,
    error,
    loadMoreError,
    filters,
    setFilters,
    resetFilters,
    loadMore,
    hasActiveFilters,
  } = useKeysetCatalog<CatalogCourseMaterial, CourseMaterialFilters>({
    initialPage: {
      items: initialCourseMaterials,
      nextCursor: initialNextCursor,
      hasMore: initialHasMore,
    },
    initialFilters: {
      ...DEFAULT_FILTERS,
      ...initialFilters,
    },
    defaultFilters: DEFAULT_FILTERS,
    isDefaultFilter: isDefaultCourseMaterialFilters,
    toUrlSearchParams: courseMaterialFiltersToSearchParams,
    fetcher: async (nextFilters, cursor, signal) => {
      const res = await client.api["course-materials"].$get(
        {
          query: {
            courseMaterialType: nextFilters.courseMaterialType || undefined,
            universityId: nextFilters.universityId || undefined,
            departmentId: nextFilters.departmentId || undefined,
            courseId: nextFilters.courseId || undefined,
            sort: nextFilters.sort || "newest",
            cursor: cursor || undefined,
          },
        },
        { init: { signal } }
      )
      if (!res.ok) {
        throw new Error("Could not load course materials. Please try again.")
      }
      const data = await res.json()
      if (
        !data ||
        typeof data !== "object" ||
        !Array.isArray(data.items) ||
        typeof data.hasMore !== "boolean"
      ) {
        throw new Error("Could not load course materials. Please try again.")
      }
      return data
    },
  })

  const emptyState = catalogEmptyState(filters)
  const activeType = filters.courseMaterialType
  const typeValue = activeType ? [activeType] : [ALL_TYPE_KEY]
  const activeSort = filters.sort ?? "newest"

  return (
    <div className="flex flex-col gap-6">
      <section
        className="flex flex-col gap-3"
        role="search"
        aria-label="Filter course materials"
      >
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            variant="outline"
            size="sm"
            spacing={2}
            value={typeValue}
            onValueChange={(next) => {
              const selected = next[0]
              if (!selected || selected === ALL_TYPE_KEY) {
                setFilters((prev) => ({
                  ...prev,
                  courseMaterialType: null,
                }))
                return
              }
              const match = courseMaterialTypeOptions.find(
                (option) => option.value === selected
              )
              setFilters((prev) => ({
                ...prev,
                courseMaterialType: match?.value ?? null,
              }))
            }}
            className="flex flex-wrap"
            aria-label="Filter by course material type"
            data-testid="course-material-type-filters"
          >
            <ToggleGroupItem
              value={ALL_TYPE_KEY}
              aria-label="All types"
              className={ACTIVE_TOGGLE_CLASSES}
            >
              All
            </ToggleGroupItem>
            {courseMaterialTypeOptions.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                aria-label={option.label}
                className={ACTIVE_TOGGLE_CLASSES}
              >
                {courseMaterialTypePillLabels[option.value]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <ToggleGroup
            variant="outline"
            size="sm"
            spacing={2}
            value={[activeSort]}
            onValueChange={(next) => {
              const selected = next[0]
              const match = SORT_OPTIONS.find(
                (option) => option.value === selected
              )
              if (!match) return
              setFilters((prev) => ({
                ...prev,
                sort: match.value,
              }))
            }}
            className="flex flex-wrap"
            aria-label="Sort course materials"
            data-testid="course-material-sort-filters"
          >
            {SORT_OPTIONS.map((option) => (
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
              setFilters((prev) => ({
                ...prev,
                universityId: nextUniversityId,
                departmentId: null,
                courseId: null,
              }))
            }
          />
          <CourseCombobox
            universityId={filters.universityId}
            departmentId={filters.departmentId}
            value={filters.courseId}
            onChange={(nextCourseId) =>
              setFilters((prev) => ({
                ...prev,
                courseId: nextCourseId,
              }))
            }
          />
        </div>
      </section>

      <section
        className="flex flex-col gap-4"
        aria-label="Course Materials"
        aria-busy={isLoading || isLoadingMore}
      >
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Search className="size-3.5 text-primary" />
          {isLoading ? (
            <p>Updating…</p>
          ) : (
            <p>
              Showing{" "}
              <strong className="font-semibold text-foreground">
                {courseMaterials.length}
              </strong>{" "}
              {courseMaterials.length === 1
                ? "course material"
                : "course materials"}
            </p>
          )}
        </div>

        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        {courseMaterials.length === 0 && !isLoading ? (
          <div
            className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-border px-6 py-10"
            data-testid="course-materials-empty-state"
          >
            <h3 className="text-base font-semibold text-foreground">
              {emptyState.title}
            </h3>
            <p className="max-w-md text-sm text-muted-foreground">
              {emptyState.description}
            </p>
            {hasActiveFilters ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetFilters}
              >
                Clear filters
              </Button>
            ) : null}
          </div>
        ) : courseMaterials.length === 0 ? null : (
          <>
            <ul
              className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
              data-testid="course-materials-grid"
            >
              {courseMaterials.map((material) => (
                <li key={material.id}>
                  <CourseMaterialCard material={material} />
                </li>
              ))}
            </ul>

            {loadMoreError ? (
              <p className="text-sm text-destructive" role="alert">
                {loadMoreError}
              </p>
            ) : null}

            {hasMore ? (
              <div className="flex justify-center pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={loadMore}
                  disabled={isLoadingMore || isLoading}
                  data-testid="course-materials-load-more"
                >
                  {isLoadingMore ? "Loading…" : "Load more"}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  )
}
