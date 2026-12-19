"use client"

import * as React from "react"
import Link from "next/link"
import {
  BookOpen,
  CheckCircle2,
  KeyRound,
  LayoutDashboard,
  Link2,
  Menu,
  MessageSquareQuote,
  MessagesSquare,
  Pencil,
  Plus,
  Settings,
  ShieldAlert,
  Trash2,
  Unlink,
  UserCheck,
} from "lucide-react"
import {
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
import { Toggle } from "@gibiverse/ui/components/toggle"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gibiverse/ui/components/toggle-group"
import { cn } from "@gibiverse/ui/lib/utils"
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

/**
 * Variant A: Contained Left Rail + Tabbed Workspace
 * - Desktop: fixed w-64 sidebar inside max-w-7xl with 2 top-level destinations
 *   (Contributions & Account Settings) and quick upload/ask actions.
 * - Mobile: sticky sub-header bar opening a slide-over navigation drawer.
 * - Contributions: clickable summary strip -> horizontal tabs -> dense list rows.
 * - Account Settings: stacked section cards in a focused max-w-2xl column.
 */
export function VariantA(props: PrototypeDashboardProps) {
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

  const [mobileNavOpen, setMobileNavOpen] = React.useState(false)
  const [page, setPage] = React.useState(1)
  const [acceptedOnly, setAcceptedOnly] = React.useState(false)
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

  const pageScopeKey = `${section}-${contributionTab}-${acceptedOnly}`
  const [prevScopeKey, setPrevScopeKey] = React.useState(pageScopeKey)
  if (pageScopeKey !== prevScopeKey) {
    setPrevScopeKey(pageScopeKey)
    setPage(1)
  }

  const [currentPw, setCurrentPw] = React.useState("")
  const [newPw, setNewPw] = React.useState("")
  const [confirmPw, setConfirmPw] = React.useState("")

  const acceptedAnswerCount = answers.filter((item) => item.isAccepted).length
  const filteredAnswers = acceptedOnly
    ? answers.filter((item) => item.isAccepted)
    : answers

  const pagedMaterials = paginateItems(materials, page)
  const pagedQuestions = paginateItems(questions, page)
  const pagedAnswers = paginateItems(filteredAnswers, page)

  const sidebarNavContent = (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
        <StudentAvatar student={user} size="md" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">
            {user.name}
          </p>
          <p className="truncate text-xs text-muted-foreground">{user.role}</p>
        </div>
      </div>

      <nav aria-label="Dashboard navigation" className="flex flex-col gap-1">
        <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
          Workspace
        </p>
        <button
          type="button"
          onClick={() => {
            onNavigateSection("contributions")
            setMobileNavOpen(false)
          }}
          className={cn(
            "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            section === "contributions"
              ? "bg-primary/10 font-semibold text-primary"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          )}
        >
          <span className="flex items-center gap-2.5">
            <LayoutDashboard className="size-4" />
            <span>Contributions</span>
          </span>
          <Badge variant="secondary" className="font-mono text-[11px]">
            {materials.length + questions.length + answers.length}
          </Badge>
        </button>

        <button
          type="button"
          onClick={() => {
            onNavigateSection("account")
            setMobileNavOpen(false)
          }}
          className={cn(
            "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            section === "account"
              ? "bg-primary/10 font-semibold text-primary"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          )}
        >
          <span className="flex items-center gap-2.5">
            <Settings className="size-4" />
            <span>Account Settings</span>
          </span>
        </button>
      </nav>

      <div className="flex flex-col gap-2 border-t border-border pt-4">
        <p className="px-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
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
    </div>
  )

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
      {/* Mobile Sub-Header Bar + Drawer Trigger */}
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
            {section === "contributions" ? "Contributions" : "Account Settings"}
          </span>
        </div>
        <Badge variant="secondary" className="font-mono text-[11px]">
          /dashboard{section === "account" ? "/account" : ""}
        </Badge>
      </div>

      {/* Mobile Slide-Over Drawer (via Dialog) */}
      <Dialog open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <DialogContent className="top-0 left-0 flex h-full max-w-xs translate-x-0 translate-y-0 flex-col gap-5 rounded-none border-r border-border p-5 sm:max-w-xs">
          <DialogHeader>
            <DialogTitle>Dashboard Navigation</DialogTitle>
            <DialogDescription className="sr-only">
              Switch between personal contributions and account settings.
            </DialogDescription>
          </DialogHeader>
          {sidebarNavContent}
        </DialogContent>
      </Dialog>

      <div className="flex flex-col gap-8 pt-6 md:flex-row md:items-start md:pt-8">
        {/* Desktop Contained Sidebar */}
        <aside className="hidden w-64 shrink-0 md:sticky md:top-24 md:block">
          {sidebarNavContent}
        </aside>

        {/* Main Content Pane */}
        <section className="min-w-0 flex-1">
          {lastActionNotice && (
            <div className="mb-4 flex items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3.5 py-2 text-xs font-medium text-primary">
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
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                  Personal Contributions
                </h1>
                <p className="text-sm text-muted-foreground">
                  Manage your Course Materials, Questions, and Answers across
                  all courses.
                </p>
              </div>

              {/* Summary Strip */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => onNavigateTab("materials")}
                  className={cn(
                    "flex items-center justify-between rounded-xl border p-4 text-left transition-all",
                    contributionTab === "materials"
                      ? "border-primary bg-primary/5 shadow-xs"
                      : "border-border bg-card hover:border-foreground/20"
                  )}
                >
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      Course Materials
                    </p>
                    <p className="mt-1 text-2xl font-bold text-foreground">
                      {materials.length}
                    </p>
                  </div>
                  <BookOpen className="size-5 text-primary" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab("questions")}
                  className={cn(
                    "flex items-center justify-between rounded-xl border p-4 text-left transition-all",
                    contributionTab === "questions"
                      ? "border-primary bg-primary/5 shadow-xs"
                      : "border-border bg-card hover:border-foreground/20"
                  )}
                >
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      Questions
                    </p>
                    <p className="mt-1 text-2xl font-bold text-foreground">
                      {questions.length}
                    </p>
                  </div>
                  <MessageSquareQuote className="size-5 text-primary" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab("answers")}
                  className={cn(
                    "flex items-center justify-between rounded-xl border p-4 text-left transition-all",
                    contributionTab === "answers"
                      ? "border-primary bg-primary/5 shadow-xs"
                      : "border-border bg-card hover:border-foreground/20"
                  )}
                >
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      Answers
                    </p>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-2xl font-bold text-foreground">
                        {answers.length}
                      </span>
                      <span className="text-xs font-medium text-primary">
                        {acceptedAnswerCount} Accepted
                      </span>
                    </div>
                  </div>
                  <MessagesSquare className="size-5 text-primary" />
                </button>
              </div>

              {/* Tab Switcher + Conditional Accepted Filter */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                <ToggleGroup
                  value={[contributionTab]}
                  onValueChange={(values) => {
                    const next = values[0] as ContributionTab | undefined
                    if (next) onNavigateTab(next)
                  }}
                  variant="outline"
                  spacing={0}
                  className="max-w-full flex-wrap"
                >
                  <ToggleGroupItem value="materials">
                    Course Materials ({materials.length})
                  </ToggleGroupItem>
                  <ToggleGroupItem value="questions">
                    Questions ({questions.length})
                  </ToggleGroupItem>
                  <ToggleGroupItem value="answers">
                    Answers ({answers.length})
                  </ToggleGroupItem>
                </ToggleGroup>

                {contributionTab === "answers" && (
                  <Toggle
                    pressed={acceptedOnly}
                    onPressedChange={setAcceptedOnly}
                    variant="outline"
                    size="sm"
                  >
                    <CheckCircle2 data-icon="inline-start" />
                    Accepted Answer only ({acceptedAnswerCount})
                  </Toggle>
                )}
              </div>

              {/* Tabular / Dense List View */}
              {contributionTab === "materials" && (
                <div className="flex flex-col gap-4">
                  <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                    {pagedMaterials.items.map((item) => {
                      const pill =
                        courseMaterialTypePillLabels[
                          item.courseMaterialType as CourseMaterialType
                        ] ?? item.courseMaterialType
                      return (
                        <div
                          key={item.id}
                          className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                              <Badge
                                variant="secondary"
                                className="font-mono text-[11px]"
                              >
                                {item.courseCode}
                              </Badge>
                              <Badge variant="outline">{pill}</Badge>
                              <span>{item.academicPeriod}</span>
                              <span>·</span>
                              <time dateTime={item.createdAt}>
                                {formatRelativeUploadDate(item.createdAt)}
                              </time>
                            </div>
                            <Link
                              href={`/course-materials/${item.id}`}
                              className="mt-1.5 block truncate text-sm font-semibold text-foreground hover:text-primary hover:underline"
                            >
                              {item.title}
                            </Link>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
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
                        </div>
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

              {contributionTab === "questions" && (
                <div className="flex flex-col gap-4">
                  <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                    {pagedQuestions.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            <Badge
                              variant="secondary"
                              className="font-mono text-[11px]"
                            >
                              {item.courseCode}
                            </Badge>
                            <span>
                              {item.answerCount}{" "}
                              {item.answerCount === 1 ? "answer" : "answers"}
                            </span>
                            {item.hasAcceptedAnswer && (
                              <Badge className="gap-1 bg-primary/10 text-primary">
                                <CheckCircle2 className="size-3" />
                                Accepted Answer
                              </Badge>
                            )}
                            <span>·</span>
                            <time dateTime={item.createdAt}>
                              {formatRelativeUploadDate(item.createdAt)}
                            </time>
                          </div>
                          <Link
                            href={`/questions/${item.id}`}
                            className="mt-1.5 block truncate text-sm font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            {item.title}
                          </Link>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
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

              {contributionTab === "answers" && (
                <div className="flex flex-col gap-4">
                  <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                    {pagedAnswers.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            <Badge
                              variant="secondary"
                              className="font-mono text-[11px]"
                            >
                              {item.courseCode}
                            </Badge>
                            {item.isAccepted && (
                              <Badge className="gap-1 bg-primary/10 text-primary">
                                <CheckCircle2 className="size-3" />
                                Accepted Answer
                              </Badge>
                            )}
                            <time dateTime={item.createdAt}>
                              {formatRelativeUploadDate(item.createdAt)}
                            </time>
                          </div>
                          <Link
                            href={`/questions/${item.questionId}`}
                            className="mt-1.5 block truncate text-sm font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            On: {item.questionTitle}
                          </Link>
                          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                            {item.excerpt}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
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
            </div>
          ) : (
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
                  <Label htmlFor="va-display-name">Display Name</Label>
                  <Input
                    id="va-display-name"
                    value={nameInput}
                    onChange={(event) => setNameInput(event.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="va-email">University Email</Label>
                  <Input id="va-email" value={user.email} disabled readOnly />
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
                    <Label htmlFor="va-current-pw">Current Password</Label>
                    <Input
                      id="va-current-pw"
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
                    <Label htmlFor="va-new-pw">New Password</Label>
                    <Input
                      id="va-new-pw"
                      type="password"
                      value={newPw}
                      onChange={(event) => setNewPw(event.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="va-confirm-pw">Confirm Password</Label>
                    <Input
                      id="va-confirm-pw"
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
