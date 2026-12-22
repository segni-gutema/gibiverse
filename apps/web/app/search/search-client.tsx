"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  Search,
  BookOpen,
  MessageSquareQuote,
  SlidersHorizontal,
  RotateCcw,
  GraduationCap,
  ArrowUpDown,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  X,
} from "lucide-react"
import { Badge } from "@gibiverse/ui/components/badge"
import { Button } from "@gibiverse/ui/components/button"
import { Input } from "@gibiverse/ui/components/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@gibiverse/ui/components/select"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gibiverse/ui/components/toggle-group"
import { client } from "@gibiverse/api-client"
import { ACTIVE_TOGGLE_CLASSES } from "@/lib/toggle-styles"
import { CourseFilterDropdown } from "@/components/course-filter-dropdown"
import { CourseMaterialCard } from "@/components/course-material-card"
import { QuestionCard } from "@/components/question-card"
import { CourseCard } from "@/components/course-card"
import type { Course, Department, University } from "@gibiverse/shared/types"
import {
  getAvailableDepartments,
  isDepartmentCompatibleWithUniversity,
  type CourseSortOption,
} from "@/app/courses/presentation"
import {
  courseMaterialTypeOptions,
  courseMaterialTypePillLabels,
  SEARCH_QUERY_MAX_LENGTH,
  type CourseMaterialType,
  type OffsetPagination,
  type SearchSort,
} from "@gibiverse/shared/types"
import {
  ALL_TAB_PREVIEW_LIMIT,
  buildPageWindow,
  buildSearchPageUrl,
  emptySearchResponse,
  formatSearchCount,
  getSearchEmptyState,
  type SearchCounts,
  type SearchFilterParams,
  type SearchResponse,
  type SearchResultCourse,
  type SearchResultCourseMaterial,
  type SearchResultQuestion,
  type SearchType,
} from "./presentation"

const ALL_OPTION = "all"
const ALL_MATERIAL_TYPE = "__all_types__"

type QuestionSearchSort = "relevance" | "newest" | "oldest"

const QUESTION_SORT_OPTIONS: { value: QuestionSearchSort; label: string }[] = [
  { value: "relevance", label: "Relevance" },
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
]

type CourseSearchSort = "relevance" | CourseSortOption

interface SearchClientProps {
  initialQuery: string
  initialType: SearchType
  initialData: SearchResponse
  initialFilters?: SearchFilterParams
  universities?: University[]
  departments?: Department[]
  courses?: Course[]
}

export function SearchClient({
  initialQuery,
  initialType,
  initialData,
  initialFilters,
  universities = [],
  departments = [],
  courses = [],
}: SearchClientProps) {
  const router = useRouter()
  const [queryInput, setQueryInput] = React.useState(initialQuery)
  const [activeTab, setActiveTab] = React.useState<SearchType>(initialType)
  const [results, setResults] = React.useState<SearchResponse>(initialData)
  const [knownCounts, setKnownCounts] = React.useState<SearchCounts | null>(
    initialData.counts
  )
  const [isLoading, setIsLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  // In-tab filter states (initialized only when matching the initial tab)
  const [materialFilters, setMaterialFilters] = React.useState<{
    courseMaterialType: CourseMaterialType | null
    universityId: string | null
    courseId: string | null
  }>({
    courseMaterialType:
      initialType === "course-materials"
        ? (initialFilters?.courseMaterialType as CourseMaterialType) || null
        : null,
    universityId:
      initialType === "course-materials"
        ? initialFilters?.universityId || null
        : null,
    courseId:
      initialType === "course-materials"
        ? initialFilters?.courseId || null
        : null,
  })

  const initialQuestionSort: QuestionSearchSort =
    initialType === "questions" &&
    (initialFilters?.sort === "newest" ||
      initialFilters?.sort === "oldest" ||
      initialFilters?.sort === "relevance")
      ? initialFilters.sort
      : "relevance"

  const [questionFilters, setQuestionFilters] = React.useState<{
    sort: QuestionSearchSort
    unanswered: boolean
    universityId: string | null
    courseId: string | null
  }>({
    sort: initialQuestionSort,
    unanswered:
      initialType === "questions" ? Boolean(initialFilters?.unanswered) : false,
    universityId:
      initialType === "questions" ? initialFilters?.universityId || null : null,
    courseId:
      initialType === "questions" ? initialFilters?.courseId || null : null,
  })

  const initialCourseSort: CourseSearchSort =
    initialType === "courses" &&
    (initialFilters?.sort === "code-asc" ||
      initialFilters?.sort === "materials-desc" ||
      initialFilters?.sort === "qa-desc" ||
      initialFilters?.sort === "relevance")
      ? initialFilters.sort
      : "relevance"

  const [courseFilters, setCourseFilters] = React.useState<{
    universityId: string
    departmentId: string
    sort: CourseSearchSort
  }>({
    universityId:
      initialType === "courses" && initialFilters?.universityId
        ? initialFilters.universityId
        : ALL_OPTION,
    departmentId:
      initialType === "courses" && initialFilters?.departmentId
        ? initialFilters.departmentId
        : ALL_OPTION,
    sort: initialCourseSort,
  })

  // Sync state if initial props change
  const [prevInitial, setPrevInitial] = React.useState({
    initialQuery,
    initialType,
    initialData,
  })
  if (
    prevInitial.initialQuery !== initialQuery ||
    prevInitial.initialType !== initialType ||
    prevInitial.initialData !== initialData
  ) {
    setPrevInitial({ initialQuery, initialType, initialData })
    setQueryInput(initialQuery)
    setActiveTab(initialType)
    setResults(initialData)
    if (initialData.counts !== null) {
      setKnownCounts(initialData.counts)
    }
  }

  const resetAllFilterStates = () => {
    setMaterialFilters({
      courseMaterialType: null,
      universityId: null,
      courseId: null,
    })
    setQuestionFilters({
      sort: "relevance",
      unanswered: false,
      universityId: null,
      courseId: null,
    })
    setCourseFilters({
      universityId: ALL_OPTION,
      departmentId: ALL_OPTION,
      sort: "relevance",
    })
  }

  const executeSearch = async (
    query: string,
    type: SearchType,
    filters: SearchFilterParams = {}
  ) => {
    setIsLoading(true)
    setError(null)
    try {
      if (!query.trim()) {
        const empty = emptySearchResponse(type)
        setResults(empty)
        setKnownCounts(empty.counts)
        return
      }

      const res = await client.api.search.$get({
        query: {
          q: query.trim(),
          type,
          universityId: filters.universityId || undefined,
          departmentId: filters.departmentId || undefined,
          courseId: filters.courseId || undefined,
          courseMaterialType: filters.courseMaterialType || undefined,
          unanswered: filters.unanswered ? "true" : undefined,
          sort: filters.sort || undefined,
          page:
            type !== "all" && filters.page ? String(filters.page) : undefined,
        },
      })
      if (!res.ok) throw new Error("Search failed")
      const data = (await res.json()) as SearchResponse
      setResults(data)
      if (data.counts !== null) {
        setKnownCounts(data.counts)
      }
    } catch {
      setError("Failed to fetch search results. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  const applyTabSearch = async (
    tab: SearchType,
    filters: SearchFilterParams = {},
    queryOverride?: string
  ) => {
    const trimmed = (queryOverride ?? results.query).trim()
    router.replace(buildSearchPageUrl(trimmed, tab, filters), { scroll: false })
    if (trimmed || queryOverride !== undefined) {
      await executeSearch(trimmed, tab, filters)
    }
  }

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = queryInput.trim()
    resetAllFilterStates()
    await applyTabSearch(
      activeTab,
      activeTab === "all" ? {} : { page: 1 },
      trimmed
    )
  }

  // Tab switch clears all tab-specific filters back to ?q=...&type=<tab>&page=1
  const handleTabChange = async (newTab: SearchType) => {
    setActiveTab(newTab)
    resetAllFilterStates()
    await applyTabSearch(newTab, { page: 1 })
  }

  const getCurrentActiveFilters = (): SearchFilterParams => {
    if (activeTab === "course-materials") {
      return {
        courseMaterialType: materialFilters.courseMaterialType,
        universityId: materialFilters.universityId,
        courseId: materialFilters.courseId,
      }
    }
    if (activeTab === "questions") {
      return {
        sort:
          questionFilters.sort !== "relevance" ? questionFilters.sort : null,
        unanswered: questionFilters.unanswered ? true : null,
        universityId: questionFilters.universityId,
        courseId: questionFilters.courseId,
      }
    }
    if (activeTab === "courses") {
      return {
        universityId:
          courseFilters.universityId !== ALL_OPTION
            ? courseFilters.universityId
            : null,
        departmentId:
          courseFilters.departmentId !== ALL_OPTION
            ? courseFilters.departmentId
            : null,
        sort: courseFilters.sort !== "relevance" ? courseFilters.sort : null,
      }
    }
    return {}
  }

  const handlePageChange = async (nextPage: number) => {
    await applyTabSearch(activeTab, {
      ...getCurrentActiveFilters(),
      page: nextPage,
    })
  }

  // --- Course Materials Filter Handlers ---
  const updateMaterialFilters = async (
    next: Partial<typeof materialFilters>
  ) => {
    const updated = { ...materialFilters, ...next }
    setMaterialFilters(updated)
    await applyTabSearch("course-materials", {
      courseMaterialType: updated.courseMaterialType,
      universityId: updated.universityId,
      courseId: updated.courseId,
      page: 1,
    })
  }

  const handleResetMaterialFilters = async () => {
    const reset = {
      courseMaterialType: null,
      universityId: null,
      courseId: null,
    }
    setMaterialFilters(reset)
    await applyTabSearch("course-materials", { page: 1 })
  }

  const hasActiveMaterialFilters = Boolean(
    materialFilters.courseMaterialType ||
    materialFilters.universityId ||
    materialFilters.courseId
  )

  // --- Questions Filter Handlers ---
  const updateQuestionFilters = async (
    next: Partial<typeof questionFilters>
  ) => {
    const updated = { ...questionFilters, ...next }
    setQuestionFilters(updated)
    await applyTabSearch("questions", {
      sort: updated.sort !== "relevance" ? updated.sort : null,
      unanswered: updated.unanswered ? true : null,
      universityId: updated.universityId,
      courseId: updated.courseId,
      page: 1,
    })
  }

  const handleResetQuestionFilters = async () => {
    const reset = {
      sort: "relevance" as QuestionSearchSort,
      unanswered: false,
      universityId: null,
      courseId: null,
    }
    setQuestionFilters(reset)
    await applyTabSearch("questions", { page: 1 })
  }

  const hasActiveQuestionFilters = Boolean(
    questionFilters.sort !== "relevance" ||
    questionFilters.unanswered ||
    questionFilters.universityId ||
    questionFilters.courseId
  )

  // --- Courses Filter Handlers ---
  const availableCourseDepartments = React.useMemo(() => {
    return getAvailableDepartments(departments, courseFilters.universityId)
  }, [departments, courseFilters.universityId])

  const updateCourseFilters = async (next: Partial<typeof courseFilters>) => {
    const updated = { ...courseFilters, ...next }
    if (
      next.universityId !== undefined &&
      updated.departmentId !== ALL_OPTION &&
      !isDepartmentCompatibleWithUniversity(
        departments,
        updated.departmentId,
        updated.universityId
      )
    ) {
      updated.departmentId = ALL_OPTION
    }
    setCourseFilters(updated)
    await applyTabSearch("courses", {
      universityId:
        updated.universityId !== ALL_OPTION ? updated.universityId : null,
      departmentId:
        updated.departmentId !== ALL_OPTION ? updated.departmentId : null,
      sort: updated.sort !== "relevance" ? (updated.sort as SearchSort) : null,
      page: 1,
    })
  }

  const handleResetCourseFilters = async () => {
    setCourseFilters({
      universityId: ALL_OPTION,
      departmentId: ALL_OPTION,
      sort: "relevance",
    })
    await applyTabSearch("courses", { page: 1 })
  }

  const hasActiveCourseFilters = Boolean(
    courseFilters.universityId !== ALL_OPTION ||
    courseFilters.departmentId !== ALL_OPTION ||
    courseFilters.sort !== "relevance"
  )

  const selectedCourseUniName =
    courseFilters.universityId !== ALL_OPTION
      ? (universities.find((u) => u.id === courseFilters.universityId)?.name ??
        null)
      : null

  const selectedCourseDeptName =
    courseFilters.departmentId !== ALL_OPTION
      ? (departments.find((d) => d.id === courseFilters.departmentId)?.name ??
        null)
      : null

  const emptyState = getSearchEmptyState(
    results.query,
    activeTab,
    activeTab === "course-materials"
      ? hasActiveMaterialFilters
      : activeTab === "questions"
        ? hasActiveQuestionFilters
        : activeTab === "courses"
          ? hasActiveCourseFilters
          : false
  )

  const displayedCounts = results.counts ?? knownCounts

  const hasNoResults =
    results.query.trim().length > 0 &&
    (displayedCounts
      ? displayedCounts.all === 0
      : results.courseMaterials.length === 0 &&
        results.questions.length === 0 &&
        results.courses.length === 0)

  const showFuzzyNotice =
    results.matchMode === "fuzzy" &&
    results.query.trim().length > 0 &&
    !hasNoResults

  return (
    <div className="flex flex-col gap-8">
      {/* Search Input Bar */}
      <form
        action="/search"
        method="GET"
        onSubmit={handleSearchSubmit}
        role="search"
        className="relative flex w-full items-center gap-2"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            name="q"
            maxLength={SEARCH_QUERY_MAX_LENGTH}
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Search course materials, questions, course codes..."
            className="h-11 w-full rounded-lg pr-4 pl-11 text-base shadow-xs md:text-sm"
            aria-label="Search across platform"
            data-testid="search-page-input"
          />
        </div>
        <Button
          type="submit"
          className="h-11 px-6 font-medium"
          disabled={isLoading}
        >
          {isLoading ? "Searching..." : "Search"}
        </Button>
      </form>

      {/* Tabs - Badges always show total unfiltered query matches (capped at 100+) */}
      <div className="border-b border-border">
        <nav
          className="-mb-px flex flex-wrap gap-6"
          aria-label="Search results tabs"
        >
          <TabButton
            active={activeTab === "all"}
            onClick={() => handleTabChange("all")}
            label="All"
            count={displayedCounts?.all ?? null}
            testId="tab-all"
          />
          <TabButton
            active={activeTab === "course-materials"}
            onClick={() => handleTabChange("course-materials")}
            label="Course Materials"
            count={displayedCounts?.courseMaterials ?? null}
            testId="tab-course-materials"
          />
          <TabButton
            active={activeTab === "questions"}
            onClick={() => handleTabChange("questions")}
            label="Questions"
            count={displayedCounts?.questions ?? null}
            testId="tab-questions"
          />
          <TabButton
            active={activeTab === "courses"}
            onClick={() => handleTabChange("courses")}
            label="Courses"
            count={displayedCounts?.courses ?? null}
            testId="tab-courses"
          />
        </nav>
      </div>

      {/* Tab-Specific Filters Bar (mirroring dedicated pages) */}
      {/* 1. Course Materials Filters (mirrors /course-materials) */}
      {activeTab === "course-materials" && (
        <section
          className="flex flex-col gap-3"
          aria-label="Filter course materials"
        >
          <div className="flex flex-wrap items-center gap-3">
            <ToggleGroup
              variant="outline"
              size="sm"
              spacing={2}
              value={[materialFilters.courseMaterialType ?? ALL_MATERIAL_TYPE]}
              onValueChange={(next) => {
                const selected = next[0]
                if (!selected || selected === ALL_MATERIAL_TYPE) {
                  updateMaterialFilters({ courseMaterialType: null })
                } else {
                  const match = courseMaterialTypeOptions.find(
                    (option) => option.value === selected
                  )
                  updateMaterialFilters({
                    courseMaterialType: match?.value ?? null,
                  })
                }
              }}
              className="flex max-w-full flex-wrap"
              aria-label="Filter by course material type"
            >
              <ToggleGroupItem
                value={ALL_MATERIAL_TYPE}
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

            <CourseFilterDropdown
              universities={universities}
              courses={courses}
              selectedUniversityId={materialFilters.universityId}
              selectedCourseId={materialFilters.courseId}
              onFilterChange={({ universityId, courseId }) =>
                updateMaterialFilters({ universityId, courseId })
              }
            />
          </div>

          {hasActiveMaterialFilters && (
            <div className="text-xs text-muted-foreground">
              Showing{" "}
              <strong className="font-semibold text-foreground">
                {results.courseMaterials.length}
              </strong>{" "}
              {displayedCounts
                ? `of ${formatSearchCount(displayedCounts.courseMaterials)} course materials`
                : "course materials"}
            </div>
          )}
        </section>
      )}

      {/* 2. Questions Filters (mirrors /questions) */}
      {activeTab === "questions" && (
        <section className="flex flex-col gap-3" aria-label="Filter questions">
          <div className="flex flex-wrap items-center gap-3">
            <ToggleGroup
              variant="outline"
              size="sm"
              spacing={2}
              value={[questionFilters.sort]}
              onValueChange={(next) => {
                const selected = next[0] as QuestionSearchSort | undefined
                const match = QUESTION_SORT_OPTIONS.find(
                  (option) => option.value === selected
                )
                if (!match) return
                updateQuestionFilters({ sort: match.value })
              }}
              className="flex max-w-full flex-wrap"
              aria-label="Sort questions"
            >
              {QUESTION_SORT_OPTIONS.map((option) => (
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

            <ToggleGroup
              variant="outline"
              size="sm"
              spacing={2}
              value={questionFilters.unanswered ? ["unanswered"] : []}
              onValueChange={(next) => {
                updateQuestionFilters({
                  unanswered: next.includes("unanswered"),
                })
              }}
              aria-label="Filter unanswered questions"
            >
              <ToggleGroupItem
                value="unanswered"
                aria-label="Unanswered"
                data-testid="search-unanswered-toggle"
                className={ACTIVE_TOGGLE_CLASSES}
              >
                Unanswered
              </ToggleGroupItem>
            </ToggleGroup>

            <CourseFilterDropdown
              universities={universities}
              courses={courses}
              selectedUniversityId={questionFilters.universityId}
              selectedCourseId={questionFilters.courseId}
              onFilterChange={({ universityId, courseId }) =>
                updateQuestionFilters({ universityId, courseId })
              }
            />
          </div>

          {hasActiveQuestionFilters && (
            <div className="text-xs text-muted-foreground">
              Showing{" "}
              <strong className="font-semibold text-foreground">
                {results.questions.length}
              </strong>{" "}
              {displayedCounts
                ? `of ${formatSearchCount(displayedCounts.questions)} questions`
                : "questions"}
            </div>
          )}
        </section>
      )}

      {/* 3. Courses Filters (mirrors /courses) */}
      {activeTab === "courses" && (
        <section
          className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5"
          aria-label="Course Filters"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {/* University Picker */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="course-university-select"
                className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80"
              >
                <GraduationCap className="size-3.5 text-primary" />
                <span>University</span>
              </label>
              <Select
                value={courseFilters.universityId}
                onValueChange={(val) =>
                  updateCourseFilters({ universityId: val ?? ALL_OPTION })
                }
              >
                <SelectTrigger
                  id="course-university-select"
                  className="w-full"
                  data-testid="search-university-select"
                >
                  <div className="flex items-center gap-2 truncate">
                    <GraduationCap className="size-3.5 shrink-0 text-muted-foreground/70" />
                    <SelectValue placeholder="All Universities" />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={ALL_OPTION}>All Universities</SelectItem>
                    {universities.map((uni) => (
                      <SelectItem key={uni.id} value={uni.id}>
                        {uni.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            {/* Cascading Department Picker */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="course-department-select"
                className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80"
              >
                <BookOpen className="size-3.5 text-primary" />
                <span>Department</span>
                {selectedCourseUniName ? (
                  <span className="text-[10px] font-normal text-muted-foreground">
                    (filtered)
                  </span>
                ) : null}
              </label>
              <Select
                value={courseFilters.departmentId}
                onValueChange={(val) =>
                  updateCourseFilters({ departmentId: val ?? ALL_OPTION })
                }
              >
                <SelectTrigger
                  id="course-department-select"
                  className="w-full"
                  data-testid="search-department-select"
                >
                  <div className="flex items-center gap-2 truncate">
                    <BookOpen className="size-3.5 shrink-0 text-muted-foreground/70" />
                    <SelectValue placeholder="All Departments" />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={ALL_OPTION}>All Departments</SelectItem>
                    {availableCourseDepartments.map((dept) => (
                      <SelectItem key={dept.id} value={dept.id}>
                        {dept.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            {/* Sort By Dropdown */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="course-sort-select"
                  className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80"
                >
                  <ArrowUpDown className="size-3.5 text-primary" />
                  <span>Sort By</span>
                </label>
                {hasActiveCourseFilters ? (
                  <button
                    type="button"
                    onClick={handleResetCourseFilters}
                    className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    <RotateCcw className="size-3" />
                    <span>Reset</span>
                  </button>
                ) : null}
              </div>
              <Select
                value={courseFilters.sort}
                onValueChange={(val) =>
                  updateCourseFilters({
                    sort: (val as CourseSearchSort) ?? "relevance",
                  })
                }
              >
                <SelectTrigger
                  id="course-sort-select"
                  className="w-full"
                  data-testid="search-course-sort-select"
                >
                  <div className="flex items-center gap-2 truncate">
                    <ArrowUpDown className="size-3.5 shrink-0 text-muted-foreground/70" />
                    <SelectValue placeholder="Sort by" />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="relevance">Relevance</SelectItem>
                    <SelectItem value="code-asc">Code (A–Z)</SelectItem>
                    <SelectItem value="materials-desc">
                      Most Materials
                    </SelectItem>
                    <SelectItem value="qa-desc">Most Active Q&amp;A</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Results Info & Active Filter Badges */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                Showing{" "}
                <strong className="font-semibold text-foreground">
                  {results.courses?.length ?? 0}
                </strong>{" "}
                {displayedCounts
                  ? `of ${formatSearchCount(displayedCounts.courses)} courses`
                  : "courses"}
              </span>

              {selectedCourseUniName ? (
                <Badge
                  variant="secondary"
                  className="flex items-center gap-1 text-[11px] font-normal"
                >
                  <GraduationCap className="size-3 text-primary" />
                  <span>Uni: {selectedCourseUniName}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateCourseFilters({ universityId: ALL_OPTION })
                    }
                    className="ml-0.5 rounded hover:text-foreground"
                    aria-label="Remove university filter"
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              ) : null}

              {selectedCourseDeptName ? (
                <Badge
                  variant="secondary"
                  className="flex items-center gap-1 text-[11px] font-normal"
                >
                  <BookOpen className="size-3 text-primary" />
                  <span>Dept: {selectedCourseDeptName}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateCourseFilters({ departmentId: ALL_OPTION })
                    }
                    className="ml-0.5 rounded hover:text-foreground"
                    aria-label="Remove department filter"
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              ) : null}
            </div>

            {hasActiveCourseFilters ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetCourseFilters}
                className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="mr-1 size-3" />
                Clear all
              </Button>
            ) : null}
          </div>
        </section>
      )}

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-lg border border-border bg-muted/30"
            />
          ))}
        </div>
      )}

      {/* Fuzzy Match Notice */}
      {showFuzzyNotice && !isLoading && (
        <div
          role="status"
          data-testid="search-fuzzy-notice"
          className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-4 py-2.5 text-sm text-foreground"
        >
          <Sparkles className="size-4 shrink-0 text-primary" />
          <span>
            No exact matches found for{" "}
            <strong className="font-semibold">{results.query}</strong>. Showing
            similar results.
          </span>
        </div>
      )}

      {/* Results Content */}
      {!isLoading && (
        <>
          {/* Empty / Zero-Results State */}
          {!results.query.trim() || hasNoResults ? (
            <div
              className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-16 text-center"
              data-testid="search-empty-state"
            >
              <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Search className="size-6" />
              </div>
              <h3 className="text-lg font-semibold text-foreground">
                {emptyState.title}
              </h3>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                {emptyState.description}
              </p>
            </div>
          ) : (
            <div className="space-y-10">
              {/* "All" Tab: Shows Course Materials, Questions, Courses (capped at 6 items per type) */}
              {activeTab === "all" && (
                <>
                  {results.courseMaterials.length > 0 && (
                    <section aria-labelledby="course-materials-section-heading">
                      <div className="mb-4 flex items-center gap-2">
                        <BookOpen className="size-5 text-primary" />
                        <h2
                          id="course-materials-section-heading"
                          className="text-lg font-bold text-foreground"
                        >
                          Course Materials
                        </h2>
                        <Badge variant="secondary">
                          {displayedCounts
                            ? formatSearchCount(displayedCounts.courseMaterials)
                            : results.courseMaterials.length}
                        </Badge>
                      </div>
                      <CourseMaterialGrid
                        courseMaterials={results.courseMaterials.slice(
                          0,
                          ALL_TAB_PREVIEW_LIMIT
                        )}
                      />
                      {(displayedCounts?.courseMaterials ?? 0) >
                        ALL_TAB_PREVIEW_LIMIT && (
                        <div className="mt-4 flex justify-center">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleTabChange("course-materials")}
                            data-testid="view-more-course-materials"
                          >
                            View more
                            <ArrowRight className="ml-1.5 size-4" />
                          </Button>
                        </div>
                      )}
                    </section>
                  )}

                  {results.questions.length > 0 && (
                    <section aria-labelledby="questions-section-heading">
                      <div className="mb-4 flex items-center gap-2">
                        <MessageSquareQuote className="size-5 text-primary" />
                        <h2
                          id="questions-section-heading"
                          className="text-lg font-bold text-foreground"
                        >
                          Questions
                        </h2>
                        <Badge variant="secondary">
                          {displayedCounts
                            ? formatSearchCount(displayedCounts.questions)
                            : results.questions.length}
                        </Badge>
                      </div>
                      <QuestionGrid
                        questions={results.questions.slice(
                          0,
                          ALL_TAB_PREVIEW_LIMIT
                        )}
                      />
                      {(displayedCounts?.questions ?? 0) >
                        ALL_TAB_PREVIEW_LIMIT && (
                        <div className="mt-4 flex justify-center">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleTabChange("questions")}
                            data-testid="view-more-questions"
                          >
                            View more
                            <ArrowRight className="ml-1.5 size-4" />
                          </Button>
                        </div>
                      )}
                    </section>
                  )}

                  {results.courses && results.courses.length > 0 && (
                    <section aria-labelledby="courses-section-heading">
                      <div className="mb-4 flex items-center gap-2">
                        <GraduationCap className="size-5 text-primary" />
                        <h2
                          id="courses-section-heading"
                          className="text-lg font-bold text-foreground"
                        >
                          Courses
                        </h2>
                        <Badge variant="secondary">
                          {displayedCounts
                            ? formatSearchCount(displayedCounts.courses)
                            : results.courses.length}
                        </Badge>
                      </div>
                      <CourseGrid
                        courses={results.courses.slice(
                          0,
                          ALL_TAB_PREVIEW_LIMIT
                        )}
                      />
                      {(displayedCounts?.courses ?? 0) >
                        ALL_TAB_PREVIEW_LIMIT && (
                        <div className="mt-4 flex justify-center">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleTabChange("courses")}
                            data-testid="view-more-courses"
                          >
                            View more
                            <ArrowRight className="ml-1.5 size-4" />
                          </Button>
                        </div>
                      )}
                    </section>
                  )}
                </>
              )}

              {/* Dedicated "Course Materials" Tab */}
              {activeTab === "course-materials" && (
                <section aria-labelledby="course-materials-tab-heading">
                  <h2 id="course-materials-tab-heading" className="sr-only">
                    Course material search results
                  </h2>
                  {results.courseMaterials.length === 0 ? (
                    <div
                      className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-border px-6 py-10"
                      data-testid="search-course-materials-empty-state"
                    >
                      <h3 className="text-base font-semibold text-foreground">
                        {emptyState.title}
                      </h3>
                      <p className="max-w-md text-sm text-muted-foreground">
                        {emptyState.description}
                      </p>
                      {hasActiveMaterialFilters && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleResetMaterialFilters}
                        >
                          Clear filters
                        </Button>
                      )}
                    </div>
                  ) : (
                    <>
                      <CourseMaterialGrid
                        courseMaterials={results.courseMaterials}
                      />
                      {results.pagination && (
                        <SearchPagination
                          pagination={results.pagination}
                          onPageChange={handlePageChange}
                        />
                      )}
                    </>
                  )}
                </section>
              )}

              {/* Dedicated "Questions" Tab */}
              {activeTab === "questions" && (
                <section aria-labelledby="questions-tab-heading">
                  <h2 id="questions-tab-heading" className="sr-only">
                    Question search results
                  </h2>
                  {results.questions.length === 0 ? (
                    <div
                      className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-border px-6 py-10"
                      data-testid="search-questions-empty-state"
                    >
                      <h3 className="text-base font-semibold text-foreground">
                        {emptyState.title}
                      </h3>
                      <p className="max-w-md text-sm text-muted-foreground">
                        {emptyState.description}
                      </p>
                      {hasActiveQuestionFilters && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleResetQuestionFilters}
                        >
                          Clear filters
                        </Button>
                      )}
                    </div>
                  ) : (
                    <>
                      <QuestionGrid questions={results.questions} />
                      {results.pagination && (
                        <SearchPagination
                          pagination={results.pagination}
                          onPageChange={handlePageChange}
                        />
                      )}
                    </>
                  )}
                </section>
              )}

              {/* Dedicated "Courses" Tab */}
              {activeTab === "courses" && (
                <section aria-labelledby="courses-tab-heading">
                  <h2 id="courses-tab-heading" className="sr-only">
                    Course search results
                  </h2>
                  {!results.courses || results.courses.length === 0 ? (
                    <div
                      className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-16 text-center"
                      data-testid="search-courses-empty-state"
                    >
                      <SlidersHorizontal className="mb-3 size-10 text-muted-foreground/60" />
                      <h3 className="text-base font-semibold text-foreground">
                        {emptyState.title}
                      </h3>
                      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                        {emptyState.description}
                      </p>
                      {hasActiveCourseFilters && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleResetCourseFilters}
                          className="mt-4"
                        >
                          Clear all filters
                        </Button>
                      )}
                    </div>
                  ) : (
                    <>
                      <CourseGrid courses={results.courses} />
                      {results.pagination && (
                        <SearchPagination
                          pagination={results.pagination}
                          onPageChange={handlePageChange}
                        />
                      )}
                    </>
                  )}
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function TabButton({
  active,
  onClick,
  label,
  count,
  testId,
}: {
  active: boolean
  onClick: () => void
  label: string
  count: number | null
  testId: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 border-b-2 pb-3 text-sm font-medium transition-colors ${
        active
          ? "border-primary text-foreground"
          : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
      }`}
      data-testid={testId}
    >
      <span>{label}</span>
      {count !== null && (
        <Badge
          variant={active ? "default" : "secondary"}
          className="rounded-full px-2 py-0.5 text-xs font-semibold"
        >
          {formatSearchCount(count)}
        </Badge>
      )}
    </button>
  )
}

function SearchPagination({
  pagination,
  onPageChange,
}: {
  pagination: OffsetPagination
  onPageChange: (page: number) => void
}) {
  if (pagination.totalPages <= 1) return null

  const pages = buildPageWindow(pagination.page, pagination.totalPages)

  return (
    <nav
      aria-label="Search results pagination"
      data-testid="search-pagination"
      className="mt-8 flex flex-wrap items-center justify-center gap-2"
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pagination.page <= 1}
        onClick={() => onPageChange(pagination.page - 1)}
        data-testid="search-pagination-prev"
      >
        <ChevronLeft className="mr-1 size-4" />
        Prev
      </Button>

      {pages.map((p) => (
        <Button
          key={p}
          type="button"
          variant={p === pagination.page ? "default" : "outline"}
          size="sm"
          aria-current={p === pagination.page ? "page" : undefined}
          onClick={() => onPageChange(p)}
          data-testid={`search-pagination-page-${p}`}
        >
          {p}
        </Button>
      ))}

      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!pagination.hasMore}
        onClick={() => onPageChange(pagination.page + 1)}
        data-testid="search-pagination-next"
      >
        Next
        <ChevronRight className="ml-1 size-4" />
      </Button>
    </nav>
  )
}

function CourseMaterialGrid({
  courseMaterials,
}: {
  courseMaterials: SearchResultCourseMaterial[]
}) {
  return (
    <ul
      className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
      data-testid="search-course-materials-grid"
    >
      {courseMaterials.map((item) => (
        <li key={item.id}>
          <CourseMaterialCard
            material={item}
            testId={`search-course-material-card-${item.id}`}
          />
        </li>
      ))}
    </ul>
  )
}

function QuestionGrid({ questions }: { questions: SearchResultQuestion[] }) {
  return (
    <ul
      className="flex max-w-4xl flex-col gap-4"
      data-testid="search-questions-grid"
    >
      {questions.map((item) => (
        <li key={item.id}>
          <QuestionCard
            question={item}
            testId={`search-question-card-${item.id}`}
          />
        </li>
      ))}
    </ul>
  )
}

function CourseGrid({ courses }: { courses: SearchResultCourse[] }) {
  return (
    <div
      className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
      data-testid="search-courses-grid"
    >
      {courses.map((course) => (
        <CourseCard
          key={course.id}
          course={course}
          testId={`search-course-card-${course.code}`}
        />
      ))}
    </div>
  )
}
