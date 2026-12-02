"use client"

import * as React from "react"
import {
  Search,
  X,
  SlidersHorizontal,
  RotateCcw,
  GraduationCap,
  BookOpen,
} from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import { Badge } from "@gibiverse/ui/components/badge"
import { CourseCard } from "@/components/course-card"
import { CourseFilterToolbar } from "@/components/course-filter-toolbar"
import {
  filterCourses,
  getAvailableDepartments,
  isDepartmentCompatibleWithUniversity,
  type Course,
  type CourseSummary,
  type Department,
  type University,
  type CourseCardData,
  type CourseSortOption,
} from "./presentation"

const ALL_OPTION = "all"

export function CourseDirectoryClient({
  universities = [],
  departments = [],
  courses = [],
}: {
  universities?: University[]
  departments: Department[]
  courses: (CourseSummary | Course)[]
}) {
  // Cascading filters & search state
  const [selectedUniversityId, setSelectedUniversityId] =
    React.useState<string>(ALL_OPTION)
  const [selectedDepartmentId, setSelectedDepartmentId] =
    React.useState<string>(ALL_OPTION)
  const [searchQuery, setSearchQuery] = React.useState<string>("")
  const [sortBy, setSortBy] = React.useState<CourseSortOption>("code-asc")

  // Normalize live courses
  const normalizedCourses: CourseCardData[] = React.useMemo(() => {
    return courses.map((c) => {
      const card = c as Partial<CourseCardData>
      const uName =
        card.universityName ||
        universities.find((u) => u.id === c.universityId)?.name ||
        ""
      const dName =
        card.departmentName ||
        departments.find((d) => d.id === c.departmentId)?.name ||
        ""
      return {
        id: c.id,
        name: c.name,
        code: c.code,
        universityId: c.universityId,
        universityName: uName,
        departmentId: c.departmentId,
        departmentName: dName,
        materialsCount: Number(card.materialsCount ?? 0),
        questionsCount: Number(card.questionsCount ?? 0),
      }
    })
  }, [courses, universities, departments])

  const availableDepartments = React.useMemo(() => {
    return getAvailableDepartments(departments, selectedUniversityId)
  }, [departments, selectedUniversityId])

  // Handle university change with cascading auto-reset
  const handleUniversityChange = (newUnivId: string) => {
    setSelectedUniversityId(newUnivId)
    if (
      selectedDepartmentId !== ALL_OPTION &&
      !isDepartmentCompatibleWithUniversity(
        departments,
        selectedDepartmentId,
        newUnivId
      )
    ) {
      setSelectedDepartmentId(ALL_OPTION)
    }
  }

  // Filtered & sorted courses
  const filteredCourses = React.useMemo(() => {
    return filterCourses(normalizedCourses, {
      universityId: selectedUniversityId,
      departmentId: selectedDepartmentId,
      searchQuery,
      sortBy,
    })
  }, [
    normalizedCourses,
    selectedUniversityId,
    selectedDepartmentId,
    searchQuery,
    sortBy,
  ])

  const hasActiveFilters =
    selectedUniversityId !== ALL_OPTION ||
    selectedDepartmentId !== ALL_OPTION ||
    searchQuery.trim().length > 0 ||
    sortBy !== "code-asc"

  const handleResetFilters = () => {
    setSelectedUniversityId(ALL_OPTION)
    setSelectedDepartmentId(ALL_OPTION)
    setSearchQuery("")
    setSortBy("code-asc")
  }

  const selectedUniversityName =
    selectedUniversityId !== ALL_OPTION
      ? (universities.find((u) => u.id === selectedUniversityId)?.name ?? null)
      : null

  const selectedDepartmentName =
    selectedDepartmentId !== ALL_OPTION
      ? (departments.find((d) => d.id === selectedDepartmentId)?.name ?? null)
      : null

  return (
    <div className="flex flex-col gap-6">
      {/* Filters & Search Toolbar with Explicit Labels */}
      <section
        className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5"
        aria-label="Course Filters"
      >
        <CourseFilterToolbar
          universities={universities}
          availableDepartments={availableDepartments}
          selectedUniversityId={selectedUniversityId}
          selectedDepartmentId={selectedDepartmentId}
          sortBy={sortBy}
          onUniversityChange={handleUniversityChange}
          onDepartmentChange={setSelectedDepartmentId}
          onSortChange={setSortBy}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={handleResetFilters}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          universityTestId="university-select"
          departmentTestId="department-select"
          sortTestId="sort-select"
          searchTestId="course-search-input"
          resetTestId="reset-filters-button"
        />

        {/* Results Info & Active Filter Badges */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Showing{" "}
              <strong className="font-semibold text-foreground">
                {filteredCourses.length}
              </strong>{" "}
              {filteredCourses.length === 1 ? "course" : "courses"}
            </span>

            {/* Active Filter Tags */}
            {selectedUniversityName ? (
              <Badge
                variant="secondary"
                className="flex items-center gap-1 text-[11px] font-normal"
              >
                <GraduationCap className="size-3 text-primary" />
                <span>Uni: {selectedUniversityName}</span>
                <button
                  type="button"
                  onClick={() => handleUniversityChange(ALL_OPTION)}
                  className="ml-0.5 rounded hover:text-foreground"
                  aria-label="Remove university filter"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}

            {selectedDepartmentName ? (
              <Badge
                variant="secondary"
                className="flex items-center gap-1 text-[11px] font-normal"
              >
                <BookOpen className="size-3 text-primary" />
                <span>Dept: {selectedDepartmentName}</span>
                <button
                  type="button"
                  onClick={() => setSelectedDepartmentId(ALL_OPTION)}
                  className="ml-0.5 rounded hover:text-foreground"
                  aria-label="Remove department filter"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}

            {searchQuery.trim() ? (
              <Badge
                variant="secondary"
                className="flex items-center gap-1 text-[11px] font-normal"
              >
                <Search className="size-3 text-primary" />
                <span>Search: &ldquo;{searchQuery.trim()}&rdquo;</span>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="ml-0.5 rounded hover:text-foreground"
                  aria-label="Remove search filter"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}
          </div>

          {hasActiveFilters ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleResetFilters}
              className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="mr-1 size-3" />
              Clear all
            </Button>
          ) : null}
        </div>
      </section>

      {/* 3-Column Responsive Course Card Grid */}
      {filteredCourses.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-16 text-center">
          <SlidersHorizontal className="mb-3 size-10 text-muted-foreground/60" />
          <h3 className="text-base font-semibold text-foreground">
            {normalizedCourses.length === 0
              ? "No courses available"
              : "No courses found"}
          </h3>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {normalizedCourses.length === 0
              ? "No courses have been seeded or created yet."
              : "No courses match the active filters. Try resetting the filters or choosing another university or department."}
          </p>
          {hasActiveFilters ? (
            <Button
              variant="outline"
              size="sm"
              onClick={handleResetFilters}
              className="mt-4"
            >
              Clear all filters
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredCourses.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </div>
      )}
    </div>
  )
}
