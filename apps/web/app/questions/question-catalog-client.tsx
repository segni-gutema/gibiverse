"use client"

import * as React from "react"
import { Button } from "@gibiverse/ui/components/button"
import { Toggle } from "@gibiverse/ui/components/toggle"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gibiverse/ui/components/toggle-group"
import { CourseFilterDropdown } from "@/components/course-filter-dropdown"
import { QuestionCard } from "@/components/question-card"
import { useKeysetCatalog } from "@/hooks/use-keyset-catalog"
import { client } from "@gibiverse/api-client"
import type { Course, University } from "@gibiverse/shared/types"
import { ACTIVE_TOGGLE_CLASSES } from "@/lib/toggle-styles"
import {
  isDefaultQuestionFilters,
  questionCatalogEmptyState,
  questionFiltersToSearchParams,
  type CatalogQuestion,
  type QuestionCatalogFilters,
  type QuestionSort,
} from "./presentation"

const SORT_OPTIONS: { value: QuestionSort; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
]

const DEFAULT_FILTERS: QuestionCatalogFilters = {
  universityId: null,
  departmentId: null,
  courseId: null,
  sort: "newest",
  unanswered: false,
}

export function QuestionCatalogClient({
  universities,
  courses,
  initialQuestions,
  initialNextCursor = null,
  initialHasMore = false,
  initialFilters = DEFAULT_FILTERS,
}: {
  universities: University[]
  courses: Course[]
  initialQuestions: CatalogQuestion[]
  initialNextCursor?: string | null
  initialHasMore?: boolean
  initialFilters?: QuestionCatalogFilters
}) {
  const {
    items: questions,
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
  } = useKeysetCatalog<CatalogQuestion, QuestionCatalogFilters>({
    initialPage: {
      items: initialQuestions,
      nextCursor: initialNextCursor,
      hasMore: initialHasMore,
    },
    initialFilters: {
      ...DEFAULT_FILTERS,
      ...initialFilters,
    },
    defaultFilters: DEFAULT_FILTERS,
    isDefaultFilter: isDefaultQuestionFilters,
    toUrlSearchParams: questionFiltersToSearchParams,
    fetcher: async (nextFilters, cursor, signal) => {
      const res = await client.api.questions.$get(
        {
          query: {
            universityId: nextFilters.universityId || undefined,
            departmentId: nextFilters.departmentId || undefined,
            courseId: nextFilters.courseId || undefined,
            sort: nextFilters.sort,
            unanswered: nextFilters.unanswered ? "true" : undefined,
            cursor: cursor || undefined,
          },
        },
        { init: { signal } }
      )
      if (!res.ok) {
        throw new Error("Could not load questions. Please try again.")
      }
      const data = await res.json()
      if (
        !data ||
        typeof data !== "object" ||
        !Array.isArray(data.items) ||
        typeof data.hasMore !== "boolean"
      ) {
        throw new Error("Could not load questions. Please try again.")
      }
      return data
    },
  })

  const emptyState = questionCatalogEmptyState(filters)

  return (
    <div className="flex flex-col gap-6">
      <section
        className="flex flex-col gap-3"
        aria-labelledby="filters-heading"
      >
        <div className="flex flex-wrap items-center gap-3">
          <ToggleGroup
            variant="outline"
            size="sm"
            spacing={2}
            value={[filters.sort]}
            onValueChange={(next) => {
              const selected = next[0] as QuestionSort | undefined
              const match = SORT_OPTIONS.find(
                (option) => option.value === selected
              )
              if (!match) return
              setFilters((prev) => ({ ...prev, sort: match.value }))
            }}
            className="flex max-w-full flex-wrap"
            aria-label="Sort questions"
            data-testid="question-sort-filters"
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

          <Toggle
            variant="outline"
            size="sm"
            pressed={Boolean(filters.unanswered)}
            onPressedChange={(pressed) =>
              setFilters((prev) => ({ ...prev, unanswered: pressed }))
            }
            aria-label="Unanswered"
            data-testid="question-unanswered-toggle"
            className={ACTIVE_TOGGLE_CLASSES}
          >
            Unanswered
          </Toggle>

          <CourseFilterDropdown
            universities={universities}
            courses={courses}
            selectedUniversityId={filters.universityId}
            selectedCourseId={filters.courseId}
            onFilterChange={({ universityId, courseId }) =>
              setFilters((prev) => ({
                ...prev,
                universityId,
                courseId,
              }))
            }
          />
        </div>
      </section>

      <section
        className="flex flex-col gap-4"
        aria-labelledby="catalog-heading"
        aria-busy={isLoading || isLoadingMore}
      >
        <div className="flex items-center justify-between gap-3">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Updating…</p>
          ) : null}
        </div>

        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        {questions.length === 0 ? (
          <div
            className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-border px-6 py-10"
            data-testid="questions-empty-state"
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
        ) : (
          <>
            <ul
              className="flex max-w-4xl flex-col gap-4"
              data-testid="questions-grid"
            >
              {questions.map((question) => {
                const course = courses?.find((c) => c.id === question.courseId)
                const universityName = course
                  ? universities?.find((u) => u.id === course.universityId)
                      ?.name
                  : null
                return (
                  <li key={question.id}>
                    <QuestionCard
                      question={question}
                      universityName={universityName}
                    />
                  </li>
                )
              })}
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
                  data-testid="questions-load-more"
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
