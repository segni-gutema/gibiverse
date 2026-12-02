"use client"

import * as React from "react"
import { Button } from "@gibiverse/ui/components/button"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gibiverse/ui/components/toggle-group"
import { CourseFilterDropdown } from "@/components/course-filter-dropdown"
import { QuestionCard } from "@/components/question-card"
import { useFilteredCatalog } from "@/hooks/use-filtered-catalog"
import { client } from "@gibiverse/api-client"
import type { Course, University } from "@gibiverse/shared/types"
import { ACTIVE_TOGGLE_CLASSES } from "@/lib/toggle-styles"
import {
  hasActiveQuestionFilters,
  questionCatalogEmptyState,
  type CatalogQuestion,
  type QuestionCatalogFilters,
  type QuestionSort,
} from "./presentation"

const SORT_OPTIONS: { value: QuestionSort; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "most_voted", label: "Most Voted" },
  { value: "unanswered", label: "Unanswered" },
]

export function QuestionCatalogClient({
  universities,
  courses,
  initialQuestions,
}: {
  universities: University[]
  courses: Course[]
  initialQuestions: CatalogQuestion[]
}) {
  const {
    data: questions,
    isLoading,
    error,
    filters,
    setFilters,
    hasActiveFilters,
  } = useFilteredCatalog<CatalogQuestion, QuestionCatalogFilters>({
    initialData: initialQuestions,
    initialFilters: {
      courseId: null,
      universityId: null,
      sort: "newest",
    },
    isDefaultFilter: (f) => !hasActiveQuestionFilters(f),
    fetcher: async (nextFilters, signal) => {
      const res = await client.api.questions.$get(
        {
          query: {
            courseId: nextFilters.courseId || undefined,
            departmentId: nextFilters.departmentId || undefined,
            sort: nextFilters.sort,
          },
        },
        { init: { signal } }
      )
      if (!res.ok)
        throw new Error("Could not load questions. Please try again.")
      return res.json()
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
        aria-busy={isLoading}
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
                onClick={() =>
                  setFilters((prev) => ({
                    ...prev,
                    courseId: null,
                    universityId: null,
                    departmentId: null,
                  }))
                }
              >
                Clear filters
              </Button>
            ) : null}
          </div>
        ) : (
          <ul
            className="flex max-w-4xl flex-col gap-4"
            data-testid="questions-grid"
          >
            {questions.map((question) => {
              const course = courses?.find((c) => c.id === question.courseId)
              const universityName = course
                ? universities?.find((u) => u.id === course.universityId)?.name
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
        )}
      </section>
    </div>
  )
}
