"use client"

import {
  Search,
  X,
  RotateCcw,
  GraduationCap,
  BookOpen,
  ArrowUpDown,
} from "lucide-react"
import { Input } from "@gibiverse/ui/components/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@gibiverse/ui/components/select"
import type { Department, University } from "@gibiverse/shared/types"
import type { CourseSortOption } from "@/app/courses/presentation"

const ALL_OPTION = "all"

export interface CourseFilterToolbarProps {
  universities: University[]
  availableDepartments: Department[]
  selectedUniversityId: string
  selectedDepartmentId: string
  sortBy: CourseSortOption
  onUniversityChange: (universityId: string) => void
  onDepartmentChange: (departmentId: string) => void
  onSortChange: (sortBy: CourseSortOption) => void
  hasActiveFilters: boolean
  onResetFilters: () => void
  searchQuery?: string
  onSearchQueryChange?: (query: string) => void
  universityTestId?: string
  departmentTestId?: string
  sortTestId?: string
  searchTestId?: string
  resetTestId?: string
}

export function CourseFilterToolbar({
  universities,
  availableDepartments,
  selectedUniversityId,
  selectedDepartmentId,
  sortBy,
  onUniversityChange,
  onDepartmentChange,
  onSortChange,
  hasActiveFilters,
  onResetFilters,
  searchQuery,
  onSearchQueryChange,
  universityTestId = "university-select",
  departmentTestId = "department-select",
  sortTestId = "sort-select",
  searchTestId = "course-search-input",
  resetTestId = "reset-filters",
}: CourseFilterToolbarProps) {
  const showSearch = onSearchQueryChange !== undefined
  const selectedUniversityName =
    selectedUniversityId !== ALL_OPTION
      ? (universities.find((u) => u.id === selectedUniversityId)?.name ?? null)
      : null

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
      {showSearch ? (
        <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-4">
          <label
            htmlFor={searchTestId}
            className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80"
          >
            <Search className="size-3.5 text-primary" />
            <span>Search Course</span>
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id={searchTestId}
              type="text"
              placeholder="Search by code (e.g. CS101) or name..."
              value={searchQuery ?? ""}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              className="pr-8 pl-9"
              data-testid={searchTestId}
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchQueryChange("")}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="size-4" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* University Picker */}
      <div
        className={
          showSearch
            ? "flex flex-col gap-1.5 sm:col-span-1 lg:col-span-3"
            : "flex flex-col gap-1.5 sm:col-span-1 lg:col-span-4"
        }
      >
        <label
          htmlFor={universityTestId}
          className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80"
        >
          <GraduationCap className="size-3.5 text-primary" />
          <span>University</span>
        </label>
        <Select
          value={selectedUniversityId}
          onValueChange={(val) => onUniversityChange(val ?? ALL_OPTION)}
        >
          <SelectTrigger
            id={universityTestId}
            className="w-full"
            data-testid={universityTestId}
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
      <div
        className={
          showSearch
            ? "flex flex-col gap-1.5 sm:col-span-1 lg:col-span-3"
            : "flex flex-col gap-1.5 sm:col-span-1 lg:col-span-4"
        }
      >
        <label
          htmlFor={departmentTestId}
          className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80"
        >
          <BookOpen className="size-3.5 text-primary" />
          <span>Department</span>
          {selectedUniversityName ? (
            <span className="text-[10px] font-normal text-muted-foreground">
              (filtered)
            </span>
          ) : null}
        </label>
        <Select
          value={selectedDepartmentId}
          onValueChange={(val) => onDepartmentChange(val ?? ALL_OPTION)}
        >
          <SelectTrigger
            id={departmentTestId}
            className="w-full"
            data-testid={departmentTestId}
          >
            <div className="flex items-center gap-2 truncate">
              <BookOpen className="size-3.5 shrink-0 text-muted-foreground/70" />
              <SelectValue placeholder="All Departments" />
            </div>
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value={ALL_OPTION}>All Departments</SelectItem>
              {availableDepartments.map((dept) => (
                <SelectItem key={dept.id} value={dept.id}>
                  {dept.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      {/* Sort By Dropdown */}
      <div
        className={
          showSearch
            ? "flex flex-col gap-1.5 sm:col-span-2 lg:col-span-2"
            : "flex flex-col gap-1.5 sm:col-span-2 lg:col-span-4"
        }
      >
        <div className="flex items-center justify-between">
          <label
            htmlFor={sortTestId}
            className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80"
          >
            <ArrowUpDown className="size-3.5 text-primary" />
            <span>Sort By</span>
          </label>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
              data-testid={resetTestId}
            >
              <RotateCcw className="size-3" />
              <span>Reset</span>
            </button>
          ) : null}
        </div>
        <Select
          value={sortBy}
          onValueChange={(val) =>
            onSortChange((val as CourseSortOption) ?? "code-asc")
          }
        >
          <SelectTrigger
            id={sortTestId}
            className="w-full"
            data-testid={sortTestId}
          >
            <SelectValue placeholder="Course Code (A-Z)" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="code-asc">Course Code (A–Z)</SelectItem>
              <SelectItem value="materials-desc">Most Materials</SelectItem>
              <SelectItem value="qa-desc">Most Q&amp;A</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}
