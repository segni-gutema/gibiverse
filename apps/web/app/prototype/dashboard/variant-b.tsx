"use client"

import * as React from "react"
import Link from "next/link"
import {
  BookOpen,
  CheckCircle2,
  KeyRound,
  Link2,
  MessageSquareQuote,
  MessagesSquare,
  Pencil,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  Unlink,
} from "lucide-react"
import {
  courseMaterialTypePillLabels,
  type CourseMaterialType,
} from "@gibiverse/shared/types"
import { Badge } from "@gibiverse/ui/components/badge"
import { Button } from "@gibiverse/ui/components/button"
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
import { Toggle } from "@gibiverse/ui/components/toggle"
import { cn } from "@gibiverse/ui/lib/utils"
import { CourseMaterialTypeIcon } from "@/components/course-material-type-icon"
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

/**
 * Variant B: Direct 4-Destination Rail + Filterable Card Grid + Split-Row Settings
 * - Desktop: borderless w-52 rail separating Course Materials, Questions,
 *   Answers, and Account Settings directly (eliminates inner tabs).
 * - Mobile: horizontal scrollable pill bar pinned below Header (zero drawer).
 * - Contributions: search + course filter toolbar + card grid / action cards.
 * - Account Settings: two-column "label left, control right" split layout.
 */
export function VariantB(props: PrototypeDashboardProps) {
  const {
    section,
    contributionTab,
    onNavigateSection,
    onNavigateTab,
    user,
    materials,
    questions,
    answers,
    lastActionNotice,
  } = props

  const [query, setQuery] = React.useState("")
  const [courseFilter, setCourseFilter] = React.useState("all")
  const [acceptedOnly, setAcceptedOnly] = React.useState(false)
  const [page, setPage] = React.useState(1)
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

  const pageScopeKey = `${section}-${contributionTab}-${query}-${courseFilter}-${acceptedOnly}`
  const [prevScopeKey, setPrevScopeKey] = React.useState(pageScopeKey)
  if (pageScopeKey !== prevScopeKey) {
    setPrevScopeKey(pageScopeKey)
    setPage(1)
  }

  const [currentPw, setCurrentPw] = React.useState("")
  const [newPw, setNewPw] = React.useState("")
  const [confirmPw, setConfirmPw] = React.useState("")

  const courseCodes = React.useMemo(() => {
    const codes = new Set<string>()
    materials.forEach((m) => codes.add(m.courseCode))
    questions.forEach((q) => codes.add(q.courseCode))
    answers.forEach((a) => codes.add(a.courseCode))
    return Array.from(codes).sort()
  }, [materials, questions, answers])

  const qLower = query.trim().toLowerCase()

  const filteredMaterials = materials.filter((item) => {
    if (courseFilter !== "all" && item.courseCode !== courseFilter) return false
    if (qLower && !item.title.toLowerCase().includes(qLower)) return false
    return true
  })

  const filteredQuestions = questions.filter((item) => {
    if (courseFilter !== "all" && item.courseCode !== courseFilter) return false
    if (qLower && !item.title.toLowerCase().includes(qLower)) return false
    return true
  })

  const filteredAnswers = answers.filter((item) => {
    if (acceptedOnly && !item.isAccepted) return false
    if (courseFilter !== "all" && item.courseCode !== courseFilter) return false
    if (
      qLower &&
      !item.questionTitle.toLowerCase().includes(qLower) &&
      !item.excerpt.toLowerCase().includes(qLower)
    ) {
      return false
    }
    return true
  })

  const pagedMaterials = paginateItems(filteredMaterials, page)
  const pagedQuestions = paginateItems(filteredQuestions, page)
  const pagedAnswers = paginateItems(filteredAnswers, page)

  const navDestinations: Array<{
    id: string
    label: string
    shortLabel: string
    count?: number
    icon: React.ComponentType<{ className?: string }>
    active: boolean
    onSelect: () => void
  }> = [
    {
      id: "materials",
      label: "Course Materials",
      shortLabel: "Materials",
      count: materials.length,
      icon: BookOpen,
      active: section === "contributions" && contributionTab === "materials",
      onSelect: () => onNavigateSection("contributions", "materials"),
    },
    {
      id: "questions",
      label: "Questions",
      shortLabel: "Questions",
      count: questions.length,
      icon: MessageSquareQuote,
      active: section === "contributions" && contributionTab === "questions",
      onSelect: () => onNavigateSection("contributions", "questions"),
    },
    {
      id: "answers",
      label: "Answers",
      shortLabel: "Answers",
      count: answers.length,
      icon: MessagesSquare,
      active: section === "contributions" && contributionTab === "answers",
      onSelect: () => onNavigateSection("contributions", "answers"),
    },
    {
      id: "account",
      label: "Account Settings",
      shortLabel: "Account",
      icon: Settings,
      active: section === "account",
      onSelect: () => onNavigateSection("account"),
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

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
      {/* Mobile Horizontal Pill Navigation (No Drawer) */}
      <nav
        aria-label="Mobile dashboard destinations"
        className="sticky top-16 z-30 -mx-4 flex items-center gap-2 overflow-x-auto border-b border-border bg-background/95 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6 md:hidden"
      >
        {navDestinations.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onSelect}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
              item.active
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            )}
          >
            <item.icon className="size-3.5" />
            <span>{item.shortLabel}</span>
            {typeof item.count === "number" && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 font-mono text-[10px]",
                  item.active
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-muted text-foreground"
                )}
              >
                {item.count}
              </span>
            )}
          </button>
        ))}
      </nav>

      <div className="flex flex-col gap-10 pt-6 md:flex-row md:items-start md:pt-8">
        {/* Desktop Borderless Direct Rail */}
        <aside className="hidden w-52 shrink-0 md:sticky md:top-24 md:block">
          <div className="flex flex-col gap-1">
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
          </div>
        </aside>

        {/* Main Content */}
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

          <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                {currentHeading}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {section === "account"
                  ? "Configure your Student display name, password, and Google sign-in."
                  : `Signed in as ${user.name} · Newest contributions first`}
              </p>
            </div>
            {section === "contributions" && (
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
                {contributionTab === "materials"
                  ? "Upload Course Material"
                  : "Ask Question"}
              </Button>
            )}
          </div>

          {section === "contributions" ? (
            <div className="flex flex-col gap-6">
              {/* Filter Toolbar matching public catalog pattern */}
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3">
                <div className="relative min-w-52 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="search"
                    placeholder={`Filter my ${contributionTab}...`}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    className="pl-8"
                  />
                </div>

                <Select
                  value={courseFilter}
                  onValueChange={(value) => {
                    if (value) setCourseFilter(value)
                  }}
                >
                  <SelectTrigger className="w-40">
                    <SelectValue>
                      {courseFilter === "all" ? "All Courses" : courseFilter}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="all">All Courses</SelectItem>
                      {courseCodes.map((code) => (
                        <SelectItem key={code} value={code}>
                          {code}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>

                {contributionTab === "answers" && (
                  <Toggle
                    pressed={acceptedOnly}
                    onPressedChange={setAcceptedOnly}
                    variant="outline"
                    size="sm"
                  >
                    <CheckCircle2 data-icon="inline-start" />
                    Accepted Answer only
                  </Toggle>
                )}
              </div>

              {/* Card Grid for Materials */}
              {contributionTab === "materials" && (
                <div className="flex flex-col gap-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {pagedMaterials.items.map((item) => {
                      const pill =
                        courseMaterialTypePillLabels[
                          item.courseMaterialType as CourseMaterialType
                        ] ?? item.courseMaterialType
                      return (
                        <article
                          key={item.id}
                          className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-4 shadow-xs transition-all hover:border-foreground/20"
                        >
                          <div className="flex items-start gap-3.5">
                            <div className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-muted/60">
                              <CourseMaterialTypeIcon
                                courseMaterialType={item.courseMaterialType}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <Badge
                                  variant="secondary"
                                  className="font-mono text-[11px]"
                                >
                                  {item.courseCode}
                                </Badge>
                                <Badge variant="outline">{pill}</Badge>
                              </div>
                              <Link
                                href={`/course-materials/${item.id}`}
                                className="mt-1.5 line-clamp-2 text-sm font-semibold text-foreground hover:text-primary hover:underline"
                              >
                                {item.title}
                              </Link>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {item.academicPeriod} ·{" "}
                                {formatRelativeUploadDate(item.createdAt)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between border-t border-border/60 pt-3">
                            <span className="truncate text-xs text-muted-foreground">
                              {item.universityName}
                            </span>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <Button
                                type="button"
                                variant="ghost"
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
                          </div>
                        </article>
                      )
                    })}
                  </div>
                  <PaginationBar
                    page={pagedMaterials.page}
                    totalPages={pagedMaterials.totalPages}
                    totalItems={pagedMaterials.totalItems}
                    onPageChange={setPage}
                  />
                </div>
              )}

              {/* Action Cards for Questions */}
              {contributionTab === "questions" && (
                <div className="flex flex-col gap-5">
                  <div className="flex flex-col gap-3">
                    {pagedQuestions.items.map((item) => (
                      <article
                        key={item.id}
                        className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs"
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
                  <PaginationBar
                    page={pagedQuestions.page}
                    totalPages={pagedQuestions.totalPages}
                    totalItems={pagedQuestions.totalItems}
                    onPageChange={setPage}
                  />
                </div>
              )}

              {/* Action Cards for Answers */}
              {contributionTab === "answers" && (
                <div className="flex flex-col gap-5">
                  <div className="flex flex-col gap-3">
                    {pagedAnswers.items.map((item) => (
                      <article
                        key={item.id}
                        className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs"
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
                            Answered {formatRelativeUploadDate(item.createdAt)}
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
                  <PaginationBar
                    page={pagedAnswers.page}
                    totalPages={pagedAnswers.totalPages}
                    totalItems={pagedAnswers.totalItems}
                    onPageChange={setPage}
                  />
                </div>
              )}

              {/* Quick switcher button so tab navigation stays synced */}
              <div className="sr-only">
                <button
                  type="button"
                  onClick={() =>
                    onNavigateTab(contributionTab as ContributionTab)
                  }
                >
                  Sync
                </button>
              </div>
            </div>
          ) : (
            /* Split-Row Settings Layout (Label Left / Control Right) */
            <div className="flex flex-col gap-6">
              <AccountAuthModeSwitch
                mode={user.accountMode}
                onChange={props.onSwitchAccountMode}
              />

              <div className="divide-y divide-border">
                {/* Row 1: Display Name */}
                <form
                  onSubmit={(event) => {
                    event.preventDefault()
                    if (nameInput.trim())
                      props.onUpdateUserName(nameInput.trim())
                  }}
                  className="grid grid-cols-1 gap-4 py-6 lg:grid-cols-3"
                >
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">
                      Display Name
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Shown beside your Course Materials, Questions, and
                      Answers.
                    </p>
                  </div>
                  <div className="flex flex-col gap-3 lg:col-span-2">
                    <Label htmlFor="vb-name" className="sr-only">
                      Display Name
                    </Label>
                    <Input
                      id="vb-name"
                      value={nameInput}
                      onChange={(event) => setNameInput(event.target.value)}
                      className="max-w-md"
                    />
                    <div>
                      <Button type="submit" size="sm">
                        Save Name
                      </Button>
                    </div>
                  </div>
                </form>

                {/* Row 2: Immutable Email */}
                <div className="grid grid-cols-1 gap-4 py-6 lg:grid-cols-3">
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">
                      Email Address
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Used for authentication and password reset links.
                      Immutable in v2.
                    </p>
                  </div>
                  <div className="flex items-center lg:col-span-2">
                    <Input
                      value={user.email}
                      disabled
                      readOnly
                      className="max-w-md"
                    />
                  </div>
                </div>

                {/* Row 3: Password */}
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
                  className="grid grid-cols-1 gap-4 py-6 lg:grid-cols-3"
                >
                  <div>
                    <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                      <KeyRound className="size-3.5 text-primary" />
                      <span>
                        {user.hasPassword ? "Change Password" : "Set Password"}
                      </span>
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {user.hasPassword
                        ? "Requires your current password and revokes older sessions if selected."
                        : "Set a password so you can sign in with email or unlink Google."}
                    </p>
                  </div>
                  <div className="flex max-w-md flex-col gap-3 lg:col-span-2">
                    {user.hasPassword && (
                      <Input
                        type="password"
                        placeholder="Current password"
                        value={currentPw}
                        onChange={(event) => setCurrentPw(event.target.value)}
                      />
                    )}
                    <Input
                      type="password"
                      placeholder="New password"
                      value={newPw}
                      onChange={(event) => setNewPw(event.target.value)}
                    />
                    <Input
                      type="password"
                      placeholder="Confirm new password"
                      value={confirmPw}
                      onChange={(event) => setConfirmPw(event.target.value)}
                    />
                    <div>
                      <Button type="submit" size="sm">
                        {user.hasPassword ? "Update Password" : "Set Password"}
                      </Button>
                    </div>
                  </div>
                </form>

                {/* Row 4: Google OAuth */}
                <div className="grid grid-cols-1 gap-4 py-6 lg:grid-cols-3">
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">
                      Google OAuth
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Requires matching Gibiverse email. Unlinking requires an
                      active password.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 lg:col-span-2">
                    <Badge
                      variant={user.hasGoogleLinked ? "secondary" : "outline"}
                    >
                      {user.hasGoogleLinked ? "Connected" : "Not connected"}
                    </Badge>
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
                </div>

                {/* Row 5: Delete Account */}
                <div className="grid grid-cols-1 gap-4 py-6 lg:grid-cols-3">
                  <div>
                    <h2 className="flex items-center gap-1.5 text-sm font-semibold text-destructive">
                      <ShieldAlert className="size-3.5" />
                      <span>Delete Account</span>
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Anonymizes your contributions as{" "}
                      <span className="font-medium text-foreground">
                        Deleted User
                      </span>{" "}
                      and deletes login credentials.
                    </p>
                  </div>
                  <div className="flex items-center lg:col-span-2">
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
