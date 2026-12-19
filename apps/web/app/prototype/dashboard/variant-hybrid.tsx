"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  ArrowUpDown,
  BookOpen,
  CheckCircle2,
  KeyRound,
  Link2,
  Menu,
  MessageSquareQuote,
  MessagesSquare,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  Unlink,
  UserCheck,
  X,
} from "lucide-react"
import {
  COURSE_MATERIAL_TYPES,
  courseMaterialTypePillLabels,
  type CourseMaterialType,
} from "@gibiverse/shared/types"
import { Badge } from "@gibiverse/ui/components/badge"
import { Button } from "@gibiverse/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@gibiverse/ui/components/dialog"
import { Input } from "@gibiverse/ui/components/input"
import { Label } from "@gibiverse/ui/components/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@gibiverse/ui/components/select"
import { cn } from "@gibiverse/ui/lib/utils"
import { CourseMaterialTypeIcon } from "@/components/course-material-type-icon"
import { StudentAvatar } from "@/components/header"
import { formatRelativeUploadDate } from "@/lib/formatters"
import {
  paginateItems,
  type ContributionTab,
  type PrototypeDashboardProps,
} from "./mock-data"
import {
  AccountAuthModeSwitch,
  DeleteAccountDialog,
  DeleteItemDialog,
  EditItemDialog,
  PaginationBar,
  type DeleteTarget,
  type EditTarget,
} from "./prototype-dialogs"

type MaterialSort = "newest" | "oldest" | "title-asc"
type QuestionStatusFilter = "all" | "accepted" | "open" | "unanswered"
type QuestionSort = "newest" | "oldest" | "most-answers"
type AnswerStatusFilter = "all" | "accepted"
type AnswerSort = "newest" | "oldest" | "accepted-first"

const MATERIAL_SORT_LABELS: Record<MaterialSort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  "title-asc": "Title (A–Z)",
}

const QUESTION_STATUS_LABELS: Record<QuestionStatusFilter, string> = {
  all: "All Statuses",
  accepted: "Has Accepted Answer",
  open: "Open (No Accepted)",
  unanswered: "Unanswered",
}

const QUESTION_SORT_LABELS: Record<QuestionSort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  "most-answers": "Most Answers",
}

const ANSWER_STATUS_LABELS: Record<AnswerStatusFilter, string> = {
  all: "All Answers",
  accepted: "Accepted Answer only",
}

const ANSWER_SORT_LABELS: Record<AnswerSort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  "accepted-first": "Accepted first",
}

/**
 * Hybrid Candidate:
 * - Desktop rail: Variant B direct 4-destination borderless rail (no inner tabs)
 * - Mobile navigation: Variant A sticky sub-header bar + slide-over Dialog drawer
 * - Contributions: 1-column Course Materials, Questions, and Answers lists with
 *   dropdown-based per-view filtering & sorting (URL-synced) and 20-item pagination
 * - Account Settings: Variant A stacked section cards
 */
export function VariantHybrid(props: PrototypeDashboardProps) {
  const {
    section,
    contributionTab,
    onNavigateSection,
    user,
    materials,
    questions,
    answers,
    lastActionNotice,
  } = props

  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const [mobileNavOpen, setMobileNavOpen] = React.useState(false)
  const [editTarget, setEditTarget] = React.useState<EditTarget | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<DeleteTarget | null>(
    null
  )
  const [deleteAccountOpen, setDeleteAccountOpen] = React.useState(false)

  const [nameInput, setNameInput] = React.useState(user.name)
  const [prevUserName, setPrevUserName] = React.useState(user.name)
  if (user.name !== prevUserName) {
    setPrevUserName(user.name)
    setNameInput(user.name)
  }

  const [currentPw, setCurrentPw] = React.useState("")
  const [newPw, setNewPw] = React.useState("")
  const [confirmPw, setConfirmPw] = React.useState("")

  // URL-synced filter, sort, and pagination params
  const query = searchParams.get("q") ?? ""
  const courseFilter = searchParams.get("course") ?? "all"
  const rawType = searchParams.get("type") ?? "all"
  const materialTypeFilter: "all" | CourseMaterialType =
    COURSE_MATERIAL_TYPES.includes(rawType as CourseMaterialType)
      ? (rawType as CourseMaterialType)
      : "all"

  const rawStatus = searchParams.get("status") ?? "all"
  const questionStatusFilter: QuestionStatusFilter =
    rawStatus === "accepted" ||
    rawStatus === "open" ||
    rawStatus === "unanswered"
      ? rawStatus
      : "all"
  const answerStatusFilter: AnswerStatusFilter =
    rawStatus === "accepted" ? "accepted" : "all"

  const rawSort = searchParams.get("sort") ?? "newest"
  const materialSort: MaterialSort =
    rawSort === "oldest" || rawSort === "title-asc" ? rawSort : "newest"
  const questionSort: QuestionSort =
    rawSort === "oldest" || rawSort === "most-answers" ? rawSort : "newest"
  const answerSort: AnswerSort =
    rawSort === "oldest" || rawSort === "accepted-first" ? rawSort : "newest"

  const parsedPage = Number.parseInt(searchParams.get("page") ?? "1", 10)
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1

  const updateQueryParams = React.useCallback(
    (
      updates: Record<string, string | null>,
      { resetPage = true }: { resetPage?: boolean } = {}
    ) => {
      const params = new URLSearchParams(searchParams.toString())
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === "" || value === "all") {
          params.delete(key)
        } else {
          params.set(key, value)
        }
      }
      if (resetPage) {
        params.delete("page")
      }
      router.replace(`${pathname}?${params.toString()}`, { scroll: false })
    },
    [pathname, router, searchParams]
  )

  const handleSelectSection = (
    nextSection: "contributions" | "account",
    nextTab?: ContributionTab
  ) => {
    setMobileNavOpen(false)
    const params = new URLSearchParams(searchParams.toString())
    params.set("section", nextSection)
    if (nextSection === "contributions" && nextTab) {
      params.set("tab", nextTab)
    } else if (nextSection === "account") {
      params.delete("tab")
    }
    params.delete("q")
    params.delete("course")
    params.delete("type")
    params.delete("status")
    params.delete("sort")
    params.delete("page")
    router.replace(`${pathname}?${params.toString()}`, { scroll: false })
    // Keep parent callback signature satisfied
    if (nextSection === "account") {
      onNavigateSection("account")
    }
  }

  // Courses scoped only to the User's contributed courses for the active view
  const courseMap = new Map<string, string>()
  const courseSource =
    contributionTab === "materials"
      ? materials
      : contributionTab === "questions"
        ? questions
        : answers
  for (const item of courseSource) {
    if (!courseMap.has(item.courseCode)) {
      courseMap.set(item.courseCode, item.universityName)
    }
  }
  const contributedCourses = Array.from(courseMap.entries())
    .map(([code, universityName]) => ({ code, universityName }))
    .sort((a, b) => a.code.localeCompare(b.code))

  const activeCourseValue = contributedCourses.some(
    (c) => c.code === courseFilter
  )
    ? courseFilter
    : "all"

  const qLower = query.trim().toLowerCase()

  const filteredMaterials = materials
    .filter((item) => {
      if (activeCourseValue !== "all" && item.courseCode !== activeCourseValue)
        return false
      if (
        materialTypeFilter !== "all" &&
        item.courseMaterialType !== materialTypeFilter
      ) {
        return false
      }
      if (
        qLower &&
        !item.title.toLowerCase().includes(qLower) &&
        !item.courseCode.toLowerCase().includes(qLower) &&
        !item.academicPeriod.toLowerCase().includes(qLower)
      ) {
        return false
      }
      return true
    })
    .sort((a, b) => {
      if (materialSort === "oldest") {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      }
      if (materialSort === "title-asc") {
        return a.title.localeCompare(b.title)
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })

  const filteredQuestions = questions
    .filter((item) => {
      if (activeCourseValue !== "all" && item.courseCode !== activeCourseValue)
        return false
      if (questionStatusFilter === "accepted" && !item.hasAcceptedAnswer)
        return false
      if (questionStatusFilter === "open" && item.hasAcceptedAnswer)
        return false
      if (questionStatusFilter === "unanswered" && item.answerCount > 0)
        return false
      if (
        qLower &&
        !item.title.toLowerCase().includes(qLower) &&
        !item.body.toLowerCase().includes(qLower) &&
        !item.courseCode.toLowerCase().includes(qLower)
      ) {
        return false
      }
      return true
    })
    .sort((a, b) => {
      if (questionSort === "oldest") {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      }
      if (questionSort === "most-answers") {
        return (
          b.answerCount - a.answerCount ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })

  const filteredAnswers = answers
    .filter((item) => {
      if (activeCourseValue !== "all" && item.courseCode !== activeCourseValue)
        return false
      if (answerStatusFilter === "accepted" && !item.isAccepted) return false
      if (
        qLower &&
        !item.questionTitle.toLowerCase().includes(qLower) &&
        !item.excerpt.toLowerCase().includes(qLower) &&
        !item.courseCode.toLowerCase().includes(qLower)
      ) {
        return false
      }
      return true
    })
    .sort((a, b) => {
      if (answerSort === "oldest") {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      }
      if (answerSort === "accepted-first") {
        return (
          Number(b.isAccepted) - Number(a.isAccepted) ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })

  const pagedMaterials = paginateItems(filteredMaterials, page)
  const pagedQuestions = paginateItems(filteredQuestions, page)
  const pagedAnswers = paginateItems(filteredAnswers, page)

  const acceptedAnswerCount = answers.filter((item) => item.isAccepted).length

  const hasActiveControls =
    Boolean(query.trim()) ||
    activeCourseValue !== "all" ||
    (contributionTab === "materials" &&
      (materialTypeFilter !== "all" || materialSort !== "newest")) ||
    (contributionTab === "questions" &&
      (questionStatusFilter !== "all" || questionSort !== "newest")) ||
    (contributionTab === "answers" &&
      (answerStatusFilter !== "all" || answerSort !== "newest"))

  const navDestinations: Array<{
    id: string
    label: string
    count?: number
    subLabel?: string
    icon: React.ComponentType<{ className?: string }>
    active: boolean
    onSelect: () => void
  }> = [
    {
      id: "materials",
      label: "Course Materials",
      count: materials.length,
      icon: BookOpen,
      active: section === "contributions" && contributionTab === "materials",
      onSelect: () => handleSelectSection("contributions", "materials"),
    },
    {
      id: "questions",
      label: "Questions",
      count: questions.length,
      icon: MessageSquareQuote,
      active: section === "contributions" && contributionTab === "questions",
      onSelect: () => handleSelectSection("contributions", "questions"),
    },
    {
      id: "answers",
      label: "Answers",
      count: answers.length,
      subLabel: `${acceptedAnswerCount} accepted`,
      icon: MessagesSquare,
      active: section === "contributions" && contributionTab === "answers",
      onSelect: () => handleSelectSection("contributions", "answers"),
    },
    {
      id: "account",
      label: "Account Settings",
      icon: Settings,
      active: section === "account",
      onSelect: () => handleSelectSection("account"),
    },
  ]

  const currentHeading =
    section === "account"
      ? "Account Settings"
      : contributionTab === "materials"
        ? "My Course Materials"
        : contributionTab === "questions"
          ? "My Questions"
          : "My Answers"

  const resetAllFilters = () => {
    updateQueryParams({
      q: null,
      course: null,
      type: null,
      status: null,
      sort: null,
    })
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
      {/* Variant A Mobile Sub-Header Bar + Slide-Over Drawer Trigger */}
      <div className="sticky top-16 z-30 -mx-4 flex items-center justify-between border-b border-border bg-background/95 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6 md:hidden">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open dashboard menu"
          >
            <Menu data-icon="inline-start" />
            Menu
          </Button>
          <span className="text-sm font-semibold text-foreground">
            {currentHeading}
          </span>
        </div>
        <Badge variant="secondary" className="font-mono text-[11px]">
          /dashboard{section === "account" ? "/account" : ""}
        </Badge>
      </div>

      {/* Variant A Mobile Slide-Over Navigation Drawer */}
      <Dialog open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <DialogContent className="top-0 left-0 flex h-full max-w-xs translate-x-0 translate-y-0 flex-col gap-5 rounded-none border-r border-border p-5 sm:max-w-xs">
          <DialogHeader>
            <DialogTitle>Dashboard Navigation</DialogTitle>
            <DialogDescription className="sr-only">
              Switch between your personal contributions and account settings.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
            <StudentAvatar student={user} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">
                {user.name}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {user.role}
              </p>
            </div>
          </div>

          <nav
            aria-label="Mobile dashboard navigation"
            className="flex flex-col gap-1"
          >
            <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Contributions
            </p>
            {navDestinations.slice(0, 3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onSelect}
                className={cn(
                  "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  item.active
                    ? "bg-primary/10 font-semibold text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <span className="flex items-center gap-2.5">
                  <item.icon className="size-4" />
                  <span>{item.label}</span>
                </span>
                <Badge variant="secondary" className="font-mono text-[11px]">
                  {item.count}
                </Badge>
              </button>
            ))}

            <div className="my-2 border-t border-border" />

            <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Settings
            </p>
            {navDestinations.slice(3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onSelect}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  item.active
                    ? "bg-primary/10 font-semibold text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <item.icon className="size-4" />
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <p className="px-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Quick Create
            </p>
            <Button
              variant="outline"
              size="sm"
              className="justify-start"
              render={<Link href="/course-materials/upload" />}
              nativeButton={false}
            >
              <Plus data-icon="inline-start" />
              Upload Course Material
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="justify-start"
              render={<Link href="/questions/ask" />}
              nativeButton={false}
            >
              <Plus data-icon="inline-start" />
              Ask Question
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="flex flex-col gap-10 pt-6 md:flex-row md:items-start md:pt-8">
        {/* Variant B Desktop Borderless Direct 4-Destination Rail */}
        <aside className="hidden w-52 shrink-0 md:sticky md:top-24 md:block">
          <nav
            aria-label="Dashboard navigation"
            className="flex flex-col gap-1"
          >
            <p className="px-2.5 pb-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Contributions
            </p>
            {navDestinations.slice(0, 3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onSelect}
                className={cn(
                  "flex items-center justify-between rounded-md px-2.5 py-2 text-sm transition-colors",
                  item.active
                    ? "bg-accent font-semibold text-accent-foreground"
                    : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                )}
              >
                <span className="flex items-center gap-2">
                  <item.icon className="size-4" />
                  <span>{item.label}</span>
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  {item.count}
                </span>
              </button>
            ))}

            <div className="my-2 border-t border-border" />

            <p className="px-2.5 pb-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Settings
            </p>
            {navDestinations.slice(3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onSelect}
                className={cn(
                  "flex items-center gap-2 rounded-md px-2.5 py-2 text-sm transition-colors",
                  item.active
                    ? "bg-accent font-semibold text-accent-foreground"
                    : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                )}
              >
                <item.icon className="size-4" />
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        {/* Main Content Pane */}
        <section className="min-w-0 flex-1">
          {lastActionNotice && (
            <div className="mb-5 flex items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3.5 py-2 text-xs font-medium text-primary">
              <span>{lastActionNotice}</span>
              <button
                type="button"
                onClick={props.onResetAll}
                className="underline hover:opacity-80"
              >
                Reset demo data
              </button>
            </div>
          )}

          {section === "contributions" ? (
            <div className="flex flex-col gap-5">
              {/* Header + Primary CTA */}
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground">
                    {currentHeading}
                  </h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {contributionTab === "answers"
                      ? `Signed in as ${user.name} · ${answers.length} total (${acceptedAnswerCount} Accepted)`
                      : `Signed in as ${user.name} · Manage your personal contributions`}
                  </p>
                </div>

                <Button
                  size="sm"
                  render={
                    <Link
                      href={
                        contributionTab === "materials"
                          ? "/course-materials/upload"
                          : "/questions/ask"
                      }
                    />
                  }
                  nativeButton={false}
                >
                  <Plus data-icon="inline-start" />
                  {contributionTab === "materials"
                    ? "Upload Course Material"
                    : "Ask Question"}
                </Button>
              </div>

              {/* Enhanced Dropdown-Based Filter & Sort Toolbar */}
              <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
                  {/* Search Input */}
                  <div className="relative sm:col-span-2 lg:col-span-5">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      type="search"
                      aria-label={`Search ${currentHeading}`}
                      placeholder={
                        contributionTab === "materials"
                          ? "Search by title, course code, or period..."
                          : contributionTab === "questions"
                            ? "Search by question title, body, or course..."
                            : "Search by question title, answer, or course..."
                      }
                      value={query}
                      onChange={(event) =>
                        updateQueryParams({ q: event.target.value })
                      }
                      className="pr-8 pl-8"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => updateQueryParams({ q: null })}
                        aria-label="Clear search"
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        <X className="size-4" />
                      </button>
                    )}
                  </div>

                  {/* Contributed Course Dropdown */}
                  <div className="lg:col-span-2">
                    <Select
                      value={activeCourseValue}
                      onValueChange={(value) =>
                        updateQueryParams({ course: value ?? "all" })
                      }
                    >
                      <SelectTrigger
                        className="w-full"
                        aria-label="Filter by course"
                      >
                        <SelectValue>
                          {activeCourseValue === "all"
                            ? "All Courses"
                            : activeCourseValue}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="all">All Courses</SelectItem>
                          {contributedCourses.map((course) => (
                            <SelectItem key={course.code} value={course.code}>
                              {course.code}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* View-Specific Filter Dropdown */}
                  <div className="lg:col-span-3">
                    {contributionTab === "materials" && (
                      <Select
                        value={materialTypeFilter}
                        onValueChange={(value) =>
                          updateQueryParams({ type: value ?? "all" })
                        }
                      >
                        <SelectTrigger
                          className="w-full"
                          aria-label="Filter by course material type"
                        >
                          <SelectValue>
                            {materialTypeFilter === "all"
                              ? "All Material Types"
                              : courseMaterialTypePillLabels[
                                  materialTypeFilter
                                ]}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="all">
                              All Material Types
                            </SelectItem>
                            {COURSE_MATERIAL_TYPES.map((materialType) => (
                              <SelectItem
                                key={materialType}
                                value={materialType}
                              >
                                {courseMaterialTypePillLabels[materialType]}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    )}

                    {contributionTab === "questions" && (
                      <Select
                        value={questionStatusFilter}
                        onValueChange={(value) =>
                          updateQueryParams({ status: value ?? "all" })
                        }
                      >
                        <SelectTrigger
                          className="w-full"
                          aria-label="Filter by question status"
                        >
                          <SelectValue>
                            {QUESTION_STATUS_LABELS[questionStatusFilter]}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {(
                              Object.keys(
                                QUESTION_STATUS_LABELS
                              ) as QuestionStatusFilter[]
                            ).map((key) => (
                              <SelectItem key={key} value={key}>
                                {QUESTION_STATUS_LABELS[key]}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    )}

                    {contributionTab === "answers" && (
                      <Select
                        value={answerStatusFilter}
                        onValueChange={(value) =>
                          updateQueryParams({ status: value ?? "all" })
                        }
                      >
                        <SelectTrigger
                          className="w-full"
                          aria-label="Filter by accepted answer status"
                        >
                          <SelectValue>
                            {ANSWER_STATUS_LABELS[answerStatusFilter]}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {(
                              Object.keys(
                                ANSWER_STATUS_LABELS
                              ) as AnswerStatusFilter[]
                            ).map((key) => (
                              <SelectItem key={key} value={key}>
                                {ANSWER_STATUS_LABELS[key]}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    )}
                  </div>

                  {/* Sort By Dropdown */}
                  <div className="lg:col-span-2">
                    {contributionTab === "materials" && (
                      <Select
                        value={materialSort}
                        onValueChange={(value) =>
                          updateQueryParams({
                            sort: value === "newest" ? null : (value ?? null),
                          })
                        }
                      >
                        <SelectTrigger
                          className="w-full"
                          aria-label="Sort course materials"
                        >
                          <div className="flex items-center gap-1.5 truncate">
                            <ArrowUpDown className="size-3.5 shrink-0 text-muted-foreground" />
                            <SelectValue>
                              {MATERIAL_SORT_LABELS[materialSort]}
                            </SelectValue>
                          </div>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {(
                              Object.keys(
                                MATERIAL_SORT_LABELS
                              ) as MaterialSort[]
                            ).map((key) => (
                              <SelectItem key={key} value={key}>
                                {MATERIAL_SORT_LABELS[key]}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    )}

                    {contributionTab === "questions" && (
                      <Select
                        value={questionSort}
                        onValueChange={(value) =>
                          updateQueryParams({
                            sort: value === "newest" ? null : (value ?? null),
                          })
                        }
                      >
                        <SelectTrigger
                          className="w-full"
                          aria-label="Sort questions"
                        >
                          <div className="flex items-center gap-1.5 truncate">
                            <ArrowUpDown className="size-3.5 shrink-0 text-muted-foreground" />
                            <SelectValue>
                              {QUESTION_SORT_LABELS[questionSort]}
                            </SelectValue>
                          </div>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {(
                              Object.keys(
                                QUESTION_SORT_LABELS
                              ) as QuestionSort[]
                            ).map((key) => (
                              <SelectItem key={key} value={key}>
                                {QUESTION_SORT_LABELS[key]}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    )}

                    {contributionTab === "answers" && (
                      <Select
                        value={answerSort}
                        onValueChange={(value) =>
                          updateQueryParams({
                            sort: value === "newest" ? null : (value ?? null),
                          })
                        }
                      >
                        <SelectTrigger
                          className="w-full"
                          aria-label="Sort answers"
                        >
                          <div className="flex items-center gap-1.5 truncate">
                            <ArrowUpDown className="size-3.5 shrink-0 text-muted-foreground" />
                            <SelectValue>
                              {ANSWER_SORT_LABELS[answerSort]}
                            </SelectValue>
                          </div>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {(
                              Object.keys(ANSWER_SORT_LABELS) as AnswerSort[]
                            ).map((key) => (
                              <SelectItem key={key} value={key}>
                                {ANSWER_SORT_LABELS[key]}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                </div>

                {/* Matching Count + Reset Filters Strip */}
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    {contributionTab === "materials" &&
                      `${filteredMaterials.length} matching Course ${filteredMaterials.length === 1 ? "Material" : "Materials"}`}
                    {contributionTab === "questions" &&
                      `${filteredQuestions.length} matching ${filteredQuestions.length === 1 ? "Question" : "Questions"}`}
                    {contributionTab === "answers" &&
                      `${filteredAnswers.length} matching ${filteredAnswers.length === 1 ? "Answer" : "Answers"}`}
                  </span>
                  {hasActiveControls && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="inline-flex items-center gap-1 font-medium text-foreground hover:text-primary"
                    >
                      <RotateCcw className="size-3" />
                      <span>Reset filters</span>
                    </button>
                  )}
                </div>
              </div>

              {/* One-Column Course Materials List */}
              {contributionTab === "materials" && (
                <div className="flex flex-col gap-5">
                  {pagedMaterials.items.length === 0 ? (
                    <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed border-border p-8 text-sm">
                      <p className="font-semibold text-foreground">
                        No matching Course Materials
                      </p>
                      <p className="text-muted-foreground">
                        Try adjusting your search or filter dropdowns.
                      </p>
                      {hasActiveControls && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={resetAllFilters}
                        >
                          Reset filters
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {pagedMaterials.items.map((item) => {
                        const pill =
                          courseMaterialTypePillLabels[
                            item.courseMaterialType as CourseMaterialType
                          ] ?? item.courseMaterialType
                        return (
                          <article
                            key={item.id}
                            className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs transition-all hover:border-foreground/20 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-3.5">
                              <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted/60">
                                <CourseMaterialTypeIcon
                                  courseMaterialType={item.courseMaterialType}
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                  <Badge
                                    variant="secondary"
                                    className="font-mono text-[11px]"
                                  >
                                    {item.courseCode}
                                  </Badge>
                                  <Badge variant="outline">{pill}</Badge>
                                  <span>{item.universityName}</span>
                                </div>
                                <Link
                                  href={`/course-materials/${item.id}`}
                                  className="mt-1.5 block truncate text-base font-semibold text-foreground hover:text-primary hover:underline"
                                >
                                  {item.title}
                                </Link>
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {item.academicPeriod} ·{" "}
                                  <time dateTime={item.createdAt}>
                                    {formatRelativeUploadDate(item.createdAt)}
                                  </time>
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5 border-t border-border/60 pt-3 sm:border-t-0 sm:pt-0">
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() =>
                                  setEditTarget({
                                    kind: "material",
                                    id: item.id,
                                    value: item.title,
                                    subtitle: `${item.courseCode} · ${item.academicPeriod}`,
                                  })
                                }
                              >
                                <Pencil data-icon="inline-start" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="destructive"
                                size="xs"
                                onClick={() =>
                                  setDeleteTarget({
                                    kind: "material",
                                    id: item.id,
                                    title: item.title,
                                  })
                                }
                              >
                                <Trash2 data-icon="inline-start" />
                                Delete
                              </Button>
                            </div>
                          </article>
                        )
                      })}
                    </div>
                  )}

                  <PaginationBar
                    page={pagedMaterials.page}
                    totalPages={pagedMaterials.totalPages}
                    totalItems={pagedMaterials.totalItems}
                    onPageChange={(nextPage) =>
                      updateQueryParams(
                        { page: nextPage <= 1 ? null : String(nextPage) },
                        { resetPage: false }
                      )
                    }
                  />
                </div>
              )}

              {/* One-Column Questions List */}
              {contributionTab === "questions" && (
                <div className="flex flex-col gap-5">
                  {pagedQuestions.items.length === 0 ? (
                    <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed border-border p-8 text-sm">
                      <p className="font-semibold text-foreground">
                        No matching Questions
                      </p>
                      <p className="text-muted-foreground">
                        Try adjusting your search or filter dropdowns.
                      </p>
                      {hasActiveControls && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={resetAllFilters}
                        >
                          Reset filters
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {pagedQuestions.items.map((item) => (
                        <article
                          key={item.id}
                          className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs transition-all hover:border-foreground/20"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <Badge
                                variant="secondary"
                                className="font-mono text-[11px]"
                              >
                                {item.courseCode}
                              </Badge>
                              <span>{item.universityName}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline">
                                {item.answerCount}{" "}
                                {item.answerCount === 1 ? "answer" : "answers"}
                              </Badge>
                              {item.hasAcceptedAnswer && (
                                <Badge className="gap-1 bg-primary/10 text-primary">
                                  <CheckCircle2 className="size-3" />
                                  Accepted Answer
                                </Badge>
                              )}
                            </div>
                          </div>

                          <Link
                            href={`/questions/${item.id}`}
                            className="text-base font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            {item.title}
                          </Link>
                          <p className="line-clamp-2 text-sm text-muted-foreground">
                            {item.body}
                          </p>

                          <div className="flex items-center justify-between border-t border-border/60 pt-3 text-xs text-muted-foreground">
                            <time dateTime={item.createdAt}>
                              Asked {formatRelativeUploadDate(item.createdAt)}
                            </time>
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() =>
                                  setEditTarget({
                                    kind: "question",
                                    id: item.id,
                                    value: item.title,
                                    subtitle: `${item.courseCode} · ${item.answerCount} answers`,
                                  })
                                }
                              >
                                <Pencil data-icon="inline-start" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="destructive"
                                size="xs"
                                onClick={() =>
                                  setDeleteTarget({
                                    kind: "question",
                                    id: item.id,
                                    title: item.title,
                                    warning: item.hasAcceptedAnswer
                                      ? "This Question already has an Accepted Answer."
                                      : undefined,
                                  })
                                }
                              >
                                <Trash2 data-icon="inline-start" />
                                Delete
                              </Button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}

                  <PaginationBar
                    page={pagedQuestions.page}
                    totalPages={pagedQuestions.totalPages}
                    totalItems={pagedQuestions.totalItems}
                    onPageChange={(nextPage) =>
                      updateQueryParams(
                        { page: nextPage <= 1 ? null : String(nextPage) },
                        { resetPage: false }
                      )
                    }
                  />
                </div>
              )}

              {/* One-Column Answers List */}
              {contributionTab === "answers" && (
                <div className="flex flex-col gap-5">
                  {pagedAnswers.items.length === 0 ? (
                    <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed border-border p-8 text-sm">
                      <p className="font-semibold text-foreground">
                        No matching Answers
                      </p>
                      <p className="text-muted-foreground">
                        Try adjusting your search or filter dropdowns.
                      </p>
                      {hasActiveControls && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={resetAllFilters}
                        >
                          Reset filters
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {pagedAnswers.items.map((item) => (
                        <article
                          key={item.id}
                          className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs transition-all hover:border-foreground/20"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <Badge
                                variant="secondary"
                                className="font-mono text-[11px]"
                              >
                                {item.courseCode}
                              </Badge>
                              <Link
                                href={`/questions/${item.questionId}`}
                                className="font-medium text-foreground hover:text-primary hover:underline"
                              >
                                {item.questionTitle}
                              </Link>
                            </div>
                            {item.isAccepted && (
                              <Badge className="gap-1 bg-primary/10 text-primary">
                                <CheckCircle2 className="size-3" />
                                Accepted Answer
                              </Badge>
                            )}
                          </div>

                          <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm text-foreground/90">
                            {item.excerpt}
                          </p>

                          <div className="flex items-center justify-between border-t border-border/60 pt-3 text-xs text-muted-foreground">
                            <time dateTime={item.createdAt}>
                              Answered{" "}
                              {formatRelativeUploadDate(item.createdAt)}
                            </time>
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() =>
                                  setEditTarget({
                                    kind: "answer",
                                    id: item.id,
                                    value: item.excerpt,
                                    subtitle: `On: ${item.questionTitle}`,
                                  })
                                }
                              >
                                <Pencil data-icon="inline-start" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="destructive"
                                size="xs"
                                onClick={() =>
                                  setDeleteTarget({
                                    kind: "answer",
                                    id: item.id,
                                    title: `Answer on "${item.questionTitle}"`,
                                  })
                                }
                              >
                                <Trash2 data-icon="inline-start" />
                                Delete
                              </Button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}

                  <PaginationBar
                    page={pagedAnswers.page}
                    totalPages={pagedAnswers.totalPages}
                    totalItems={pagedAnswers.totalItems}
                    onPageChange={(nextPage) =>
                      updateQueryParams(
                        { page: nextPage <= 1 ? null : String(nextPage) },
                        { resetPage: false }
                      )
                    }
                  />
                </div>
              )}
            </div>
          ) : (
            /* Variant A Stacked Account Settings Cards */
            <div className="flex max-w-2xl flex-col gap-6">
              <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                  Account Settings
                </h1>
                <p className="text-sm text-muted-foreground">
                  Update your display name, sign-in credentials, and connected
                  Google authentication.
                </p>
              </div>

              <AccountAuthModeSwitch
                mode={user.accountMode}
                onChange={props.onSwitchAccountMode}
              />

              {/* Identity Card */}
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  if (nameInput.trim()) props.onUpdateUserName(nameInput.trim())
                }}
                className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5"
              >
                <div className="flex items-center gap-2">
                  <UserCheck className="size-4 text-primary" />
                  <h2 className="text-base font-semibold text-foreground">
                    Identity
                  </h2>
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="vh-display-name">Display Name</Label>
                  <Input
                    id="vh-display-name"
                    value={nameInput}
                    onChange={(event) => setNameInput(event.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="vh-email">University Email</Label>
                  <Input id="vh-email" value={user.email} disabled readOnly />
                  <p className="text-xs text-muted-foreground">
                    Email address is immutable in v2.
                  </p>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" size="sm">
                    Save Display Name
                  </Button>
                </div>
              </form>

              {/* Password Card */}
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  props.onSetOrChangePassword(
                    user.hasPassword ? "change" : "set"
                  )
                  setCurrentPw("")
                  setNewPw("")
                  setConfirmPw("")
                }}
                className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="size-4 text-primary" />
                    <h2 className="text-base font-semibold text-foreground">
                      {user.hasPassword ? "Change Password" : "Set Password"}
                    </h2>
                  </div>
                  <Badge variant="outline">
                    {user.hasPassword ? "Password active" : "Passwordless"}
                  </Badge>
                </div>

                {user.hasPassword ? (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="vh-current-pw">Current Password</Label>
                    <Input
                      id="vh-current-pw"
                      type="password"
                      value={currentPw}
                      onChange={(event) => setCurrentPw(event.target.value)}
                    />
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    You signed up with Google OAuth. Set a password if you want
                    email/password sign-in or need to unlink Google later.
                  </p>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="vh-new-pw">New Password</Label>
                    <Input
                      id="vh-new-pw"
                      type="password"
                      value={newPw}
                      onChange={(event) => setNewPw(event.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="vh-confirm-pw">Confirm Password</Label>
                    <Input
                      id="vh-confirm-pw"
                      type="password"
                      value={confirmPw}
                      onChange={(event) => setConfirmPw(event.target.value)}
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" size="sm">
                    {user.hasPassword ? "Update Password" : "Set Password"}
                  </Button>
                </div>
              </form>

              {/* Google OAuth Link/Unlink */}
              <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-foreground">
                      Google Sign-In
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {user.hasGoogleLinked
                        ? `Linked to ${user.email}`
                        : "Link your Google account matching your Gibiverse email."}
                    </p>
                  </div>
                  {user.hasGoogleLinked ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!user.hasPassword}
                      onClick={props.onToggleGoogleLink}
                    >
                      <Unlink data-icon="inline-start" />
                      Unlink Google
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={props.onToggleGoogleLink}
                    >
                      <Link2 data-icon="inline-start" />
                      Link Google
                    </Button>
                  )}
                </div>
                {user.hasGoogleLinked && !user.hasPassword && (
                  <p className="text-xs text-muted-foreground">
                    Set a password first before unlinking Google so you cannot
                    lock yourself out.
                  </p>
                )}
              </div>

              {/* Danger Zone */}
              <div className="flex flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-5">
                <div className="flex items-center gap-2 text-destructive">
                  <ShieldAlert className="size-4" />
                  <h2 className="text-base font-semibold">Danger Zone</h2>
                </div>
                <p className="text-xs text-muted-foreground">
                  Deleting your account removes your login credentials while
                  anonymizing your Course Materials, Questions, and Answers as{" "}
                  <span className="font-medium text-foreground">
                    Deleted User
                  </span>
                  .
                </p>
                <div>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => setDeleteAccountOpen(true)}
                  >
                    Delete Account
                  </Button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      <EditItemDialog
        target={editTarget}
        onClose={() => setEditTarget(null)}
        onSave={(target, nextValue) => {
          if (target.kind === "material")
            props.onEditMaterial(target.id, nextValue)
          if (target.kind === "question")
            props.onEditQuestion(target.id, nextValue)
          if (target.kind === "answer") props.onEditAnswer(target.id, nextValue)
        }}
      />
      <DeleteItemDialog
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={(target) => {
          if (target.kind === "material") props.onDeleteMaterial(target.id)
          if (target.kind === "question") props.onDeleteQuestion(target.id)
          if (target.kind === "answer") props.onDeleteAnswer(target.id)
        }}
      />
      <DeleteAccountDialog
        open={deleteAccountOpen}
        user={user}
        onClose={() => setDeleteAccountOpen(false)}
        onConfirm={props.onSimulateDeleteAccount}
      />
    </div>
  )
}
