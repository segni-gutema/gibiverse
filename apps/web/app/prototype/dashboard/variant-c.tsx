"use client"

import * as React from "react"
import Link from "next/link"
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  KeyRound,
  LayoutDashboard,
  Library,
  Link2,
  MessageSquareQuote,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@gibiverse/ui/components/dialog"
import { Input } from "@gibiverse/ui/components/input"
import { Label } from "@gibiverse/ui/components/label"
import { Textarea } from "@gibiverse/ui/components/textarea"
import { Toggle } from "@gibiverse/ui/components/toggle"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gibiverse/ui/components/toggle-group"
import { cn } from "@gibiverse/ui/lib/utils"
import { StudentAvatar } from "@/components/header"
import { formatRelativeUploadDate } from "@/lib/formatters"
import { paginateItems, type PrototypeDashboardProps } from "./mock-data"
import {
  AccountAuthModeSwitch,
  DeleteAccountDialog,
  DeleteItemDialog,
  PaginationBar,
  type DeleteTarget,
  type EditTarget,
} from "./prototype-dialogs"

type StreamFilter = "all" | "materials" | "questions" | "answers"
type AccountSubTab = "general" | "security" | "danger"

type StreamItem =
  | {
      kind: "material"
      id: string
      title: string
      courseCode: string
      badgeLabel: string
      meta: string
      createdAt: string
      href: string
      editValue: string
    }
  | {
      kind: "question"
      id: string
      title: string
      courseCode: string
      badgeLabel: string
      meta: string
      isAccepted?: boolean
      createdAt: string
      href: string
      editValue: string
    }
  | {
      kind: "answer"
      id: string
      title: string
      courseCode: string
      badgeLabel: string
      meta: string
      isAccepted?: boolean
      createdAt: string
      href: string
      editValue: string
    }

/**
 * Variant C: Collapsible Edge-to-Edge --sidebar Rail + Unified Stream & Right Quick-Edit Sheet
 * - Desktop: edge-to-edge --sidebar rail collapsible between w-60 and w-16 icon-only.
 * - Mobile: expandable breadcrumb accordion bar (Dashboard / Contributions ▾).
 * - Contributions: unified newest-first stream with type chips (All / Materials /
 *   Questions / Answers) + right-side quick-edit sheet.
 * - Account Settings: horizontal sub-tabs (General / Password & Google / Danger Zone).
 */
export function VariantC(props: PrototypeDashboardProps) {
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

  const [collapsed, setCollapsed] = React.useState(false)
  const [mobileAccordionOpen, setMobileAccordionOpen] = React.useState(false)
  const [streamFilter, setStreamFilter] = React.useState<StreamFilter>("all")
  const [acceptedOnly, setAcceptedOnly] = React.useState(false)
  const [page, setPage] = React.useState(1)
  const [accountTab, setAccountTab] = React.useState<AccountSubTab>("general")

  const [editTarget, setEditTarget] = React.useState<EditTarget | null>(null)
  const [editDraft, setEditDraft] = React.useState("")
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

  const [prevEditTarget, setPrevEditTarget] = React.useState(editTarget)
  if (editTarget !== prevEditTarget) {
    setPrevEditTarget(editTarget)
    setEditDraft(editTarget?.value ?? "")
  }

  const pageScopeKey = `${section}-${streamFilter}-${acceptedOnly}`
  const [prevScopeKey, setPrevScopeKey] = React.useState(pageScopeKey)
  if (pageScopeKey !== prevScopeKey) {
    setPrevScopeKey(pageScopeKey)
    setPage(1)
  }

  const [currentPw, setCurrentPw] = React.useState("")
  const [newPw, setNewPw] = React.useState("")
  const [confirmPw, setConfirmPw] = React.useState("")

  const unifiedStream = React.useMemo<StreamItem[]>(() => {
    const materialItems: StreamItem[] = materials.map((m) => ({
      kind: "material",
      id: m.id,
      title: m.title,
      courseCode: m.courseCode,
      badgeLabel:
        courseMaterialTypePillLabels[
          m.courseMaterialType as CourseMaterialType
        ] ?? m.courseMaterialType,
      meta: m.academicPeriod,
      createdAt: m.createdAt,
      href: `/course-materials/${m.id}`,
      editValue: m.title,
    }))
    const questionItems: StreamItem[] = questions.map((q) => ({
      kind: "question",
      id: q.id,
      title: q.title,
      courseCode: q.courseCode,
      badgeLabel: "Question",
      meta: `${q.answerCount} ${q.answerCount === 1 ? "answer" : "answers"}`,
      isAccepted: q.hasAcceptedAnswer,
      createdAt: q.createdAt,
      href: `/questions/${q.id}`,
      editValue: q.title,
    }))
    const answerItems: StreamItem[] = answers.map((a) => ({
      kind: "answer",
      id: a.id,
      title: a.questionTitle,
      courseCode: a.courseCode,
      badgeLabel: "Answer",
      meta: a.excerpt,
      isAccepted: a.isAccepted,
      createdAt: a.createdAt,
      href: `/questions/${a.questionId}`,
      editValue: a.excerpt,
    }))

    return [...materialItems, ...questionItems, ...answerItems].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
  }, [materials, questions, answers])

  const filteredStream = unifiedStream.filter((item) => {
    if (streamFilter === "materials" && item.kind !== "material") return false
    if (streamFilter === "questions" && item.kind !== "question") return false
    if (streamFilter === "answers" && item.kind !== "answer") return false
    if (acceptedOnly) {
      if (item.kind === "material") return false
      if (!item.isAccepted) return false
    }
    return true
  })

  const pagedStream = paginateItems(filteredStream, page)
  const acceptedAnswerCount = answers.filter((item) => item.isAccepted).length

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col pb-20 md:flex-row">
      {/* Mobile Expandable Breadcrumb Accordion Bar */}
      <div className="sticky top-16 z-30 border-b border-border bg-sidebar text-sidebar-foreground md:hidden">
        <button
          type="button"
          onClick={() => setMobileAccordionOpen((prev) => !prev)}
          aria-expanded={mobileAccordionOpen}
          className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium"
        >
          <span className="flex items-center gap-2">
            <StudentAvatar student={user} size="sm" />
            <span className="text-muted-foreground">Dashboard</span>
            <span className="text-muted-foreground">/</span>
            <span className="font-semibold text-foreground">
              {section === "contributions"
                ? "Contributions"
                : "Account Settings"}
            </span>
          </span>
          <ChevronDown
            className={cn(
              "size-4 text-muted-foreground transition-transform",
              mobileAccordionOpen && "rotate-180"
            )}
          />
        </button>

        {mobileAccordionOpen && (
          <div className="flex flex-col gap-1 border-t border-sidebar-border px-3 py-2">
            <button
              type="button"
              onClick={() => {
                onNavigateSection("contributions")
                setMobileAccordionOpen(false)
              }}
              className={cn(
                "flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium",
                section === "contributions"
                  ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/80"
              )}
            >
              <span className="flex items-center gap-2">
                <LayoutDashboard className="size-4" />
                <span>Contributions</span>
              </span>
              <Badge variant="secondary" className="font-mono text-[11px]">
                {unifiedStream.length}
              </Badge>
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigateSection("account")
                setMobileAccordionOpen(false)
              }}
              className={cn(
                "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium",
                section === "account"
                  ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/80"
              )}
            >
              <Settings className="size-4" />
              <span>Account Settings</span>
            </button>
          </div>
        )}
      </div>

      {/* Edge-to-Edge Collapsible --sidebar Rail */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col justify-between border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-all md:sticky md:top-16 md:flex md:h-[calc(100vh-4rem)]",
          collapsed ? "w-16" : "w-60"
        )}
      >
        <div className="flex flex-col gap-4 p-3">
          {/* Student Header + Collapse Toggle */}
          <div
            className={cn(
              "flex items-center",
              collapsed ? "justify-center" : "justify-between gap-2"
            )}
          >
            {!collapsed && (
              <div className="flex min-w-0 items-center gap-2.5">
                <StudentAvatar student={user} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{user.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {user.role}
                  </p>
                </div>
              </div>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
          </div>

          <nav
            aria-label="Collapsible dashboard sidebar"
            className="flex flex-col gap-1"
          >
            <button
              type="button"
              onClick={() => onNavigateSection("contributions")}
              title="Contributions"
              className={cn(
                "flex items-center rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                collapsed ? "justify-center" : "justify-between",
                section === "contributions"
                  ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
              )}
            >
              <span className="flex items-center gap-2.5">
                <LayoutDashboard className="size-4 shrink-0" />
                {!collapsed && <span>Contributions</span>}
              </span>
              {!collapsed && (
                <Badge variant="outline" className="font-mono text-[11px]">
                  {unifiedStream.length}
                </Badge>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection("account")}
              title="Account Settings"
              className={cn(
                "flex items-center rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                collapsed ? "justify-center" : "gap-2.5",
                section === "account"
                  ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
              )}
            >
              <Settings className="size-4 shrink-0" />
              {!collapsed && <span>Account Settings</span>}
            </button>
          </nav>

          <div className="border-t border-sidebar-border pt-3">
            {!collapsed && (
              <p className="px-2.5 pb-1.5 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                Public Catalog
              </p>
            )}
            <div className="flex flex-col gap-1">
              <Link
                href="/courses"
                title="Courses"
                className={cn(
                  "flex items-center rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                  collapsed ? "justify-center" : "gap-2.5"
                )}
              >
                <Library className="size-3.5 shrink-0" />
                {!collapsed && <span>Course Directory</span>}
              </Link>
              <Link
                href="/course-materials"
                title="Course Materials"
                className={cn(
                  "flex items-center rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                  collapsed ? "justify-center" : "gap-2.5"
                )}
              >
                <BookOpen className="size-3.5 shrink-0" />
                {!collapsed && <span>Course Materials</span>}
              </Link>
              <Link
                href="/questions"
                title="Q&A"
                className={cn(
                  "flex items-center rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                  collapsed ? "justify-center" : "gap-2.5"
                )}
              >
                <MessageSquareQuote className="size-3.5 shrink-0" />
                {!collapsed && <span>Q&A</span>}
              </Link>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Fluid Workspace */}
      <section className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto flex max-w-5xl flex-col gap-6">
          {lastActionNotice && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3.5 py-2 text-xs font-medium text-primary">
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
            <>
              {/* Compact Single-Line Stat Strip */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground">
                    Contributions Stream
                  </h1>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {materials.length} Course Materials · {questions.length}{" "}
                    Questions · {answers.length} Answers ({acceptedAnswerCount}{" "}
                    Accepted)
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    render={<Link href="/course-materials/upload" />}
                    nativeButton={false}
                  >
                    Upload Material
                  </Button>
                  <Button
                    size="sm"
                    render={<Link href="/questions/ask" />}
                    nativeButton={false}
                  >
                    Ask Question
                  </Button>
                </div>
              </div>

              {/* Unified Stream Filter Chips */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <ToggleGroup
                  value={[streamFilter]}
                  onValueChange={(values) => {
                    const next = values[0] as StreamFilter | undefined
                    if (next) {
                      setStreamFilter(next)
                      if (next !== "all") onNavigateTab(next)
                    }
                  }}
                  variant="outline"
                  spacing={1}
                  className="max-w-full flex-wrap"
                >
                  <ToggleGroupItem value="all">
                    All ({unifiedStream.length})
                  </ToggleGroupItem>
                  <ToggleGroupItem value="materials">
                    Materials ({materials.length})
                  </ToggleGroupItem>
                  <ToggleGroupItem value="questions">
                    Questions ({questions.length})
                  </ToggleGroupItem>
                  <ToggleGroupItem value="answers">
                    Answers ({answers.length})
                  </ToggleGroupItem>
                </ToggleGroup>

                {(streamFilter === "all" ||
                  streamFilter === "answers" ||
                  contributionTab === "answers") && (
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

              {/* Compact Stream Table */}
              <div className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="hidden grid-cols-12 gap-3 border-b border-border bg-muted/40 px-4 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase sm:grid">
                  <span className="col-span-2">Type / Course</span>
                  <span className="col-span-6">Contribution</span>
                  <span className="col-span-2">Updated</span>
                  <span className="col-span-2 text-right">Actions</span>
                </div>

                <div className="divide-y divide-border">
                  {pagedStream.items.map((item) => (
                    <div
                      key={`${item.kind}-${item.id}`}
                      className="grid grid-cols-1 items-center gap-3 px-4 py-3 sm:grid-cols-12"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2">
                        <Badge
                          variant="secondary"
                          className="font-mono text-[11px]"
                        >
                          {item.courseCode}
                        </Badge>
                        <Badge variant="outline" className="text-[11px]">
                          {item.badgeLabel}
                        </Badge>
                      </div>

                      <div className="min-w-0 sm:col-span-6">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={item.href}
                            className="truncate text-sm font-medium text-foreground hover:text-primary hover:underline"
                          >
                            {item.kind === "answer"
                              ? `On: ${item.title}`
                              : item.title}
                          </Link>
                          {item.kind !== "material" && item.isAccepted && (
                            <Badge className="gap-1 bg-primary/10 text-primary">
                              <CheckCircle2 className="size-3" />
                              Accepted
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {item.meta}
                        </p>
                      </div>

                      <div className="text-xs text-muted-foreground sm:col-span-2">
                        <time dateTime={item.createdAt}>
                          {formatRelativeUploadDate(item.createdAt)}
                        </time>
                      </div>

                      <div className="flex items-center gap-1 sm:col-span-2 sm:justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Edit ${item.title}`}
                          onClick={() =>
                            setEditTarget({
                              kind: item.kind,
                              id: item.id,
                              value: item.editValue,
                              subtitle: `${item.courseCode} · ${item.badgeLabel}`,
                            })
                          }
                        >
                          <Pencil />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Delete ${item.title}`}
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                          onClick={() =>
                            setDeleteTarget({
                              kind: item.kind,
                              id: item.id,
                              title: item.title,
                            })
                          }
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <PaginationBar
                page={pagedStream.page}
                totalPages={pagedStream.totalPages}
                totalItems={pagedStream.totalItems}
                onPageChange={setPage}
              />
            </>
          ) : (
            /* Tabbed Account Settings */
            <div className="flex max-w-3xl flex-col gap-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                  Account Settings
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Jump directly to identity, sign-in methods, or account
                  deletion.
                </p>
              </div>

              <AccountAuthModeSwitch
                mode={user.accountMode}
                onChange={props.onSwitchAccountMode}
              />

              <ToggleGroup
                value={[accountTab]}
                onValueChange={(values) => {
                  const next = values[0] as AccountSubTab | undefined
                  if (next) setAccountTab(next)
                }}
                variant="outline"
                spacing={0}
              >
                <ToggleGroupItem value="general">General</ToggleGroupItem>
                <ToggleGroupItem value="security">
                  Password &amp; Google
                </ToggleGroupItem>
                <ToggleGroupItem value="danger">Danger Zone</ToggleGroupItem>
              </ToggleGroup>

              {accountTab === "general" && (
                <form
                  onSubmit={(event) => {
                    event.preventDefault()
                    if (nameInput.trim())
                      props.onUpdateUserName(nameInput.trim())
                  }}
                  className="flex flex-col gap-5 rounded-xl border border-border bg-card p-6"
                >
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="vc-name">Display Name</Label>
                    <Input
                      id="vc-name"
                      value={nameInput}
                      onChange={(event) => setNameInput(event.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="vc-email">University Email</Label>
                    <Input id="vc-email" value={user.email} disabled readOnly />
                    <p className="text-xs text-muted-foreground">
                      Email cannot be changed in v2.
                    </p>
                  </div>
                  <div>
                    <Button type="submit" size="sm">
                      Save General Settings
                    </Button>
                  </div>
                </form>
              )}

              {accountTab === "security" && (
                <div className="flex flex-col gap-5">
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
                    className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6"
                  >
                    <div className="flex items-center gap-2">
                      <KeyRound className="size-4 text-primary" />
                      <h2 className="text-base font-semibold">
                        {user.hasPassword ? "Change Password" : "Set Password"}
                      </h2>
                    </div>
                    {user.hasPassword && (
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="vc-current-pw">Current Password</Label>
                        <Input
                          id="vc-current-pw"
                          type="password"
                          value={currentPw}
                          onChange={(event) => setCurrentPw(event.target.value)}
                        />
                      </div>
                    )}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="vc-new-pw">New Password</Label>
                        <Input
                          id="vc-new-pw"
                          type="password"
                          value={newPw}
                          onChange={(event) => setNewPw(event.target.value)}
                        />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="vc-confirm-pw">Confirm Password</Label>
                        <Input
                          id="vc-confirm-pw"
                          type="password"
                          value={confirmPw}
                          onChange={(event) => setConfirmPw(event.target.value)}
                        />
                      </div>
                    </div>
                    <div>
                      <Button type="submit" size="sm">
                        {user.hasPassword ? "Update Password" : "Set Password"}
                      </Button>
                    </div>
                  </form>

                  <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-6">
                    <div>
                      <h2 className="text-sm font-semibold">
                        Google OAuth Account
                      </h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {user.hasGoogleLinked
                          ? `Linked to ${user.email}`
                          : "Link Google matching your Gibiverse email."}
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
                </div>
              )}

              {accountTab === "danger" && (
                <div className="flex flex-col gap-4 rounded-xl border border-destructive/40 bg-destructive/5 p-6">
                  <div className="flex items-center gap-2 text-destructive">
                    <ShieldAlert className="size-4" />
                    <h2 className="text-base font-semibold">Delete Account</h2>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Deleting your account permanently removes your sign-in
                    identity while preserving your Course Materials, Questions,
                    and Answers under{" "}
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
                      Delete My Account
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Right Slide-Over Quick-Edit Inspector (instead of centered modal) */}
      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => !open && setEditTarget(null)}
      >
        <DialogContent className="top-0 right-0 left-auto flex h-full max-w-md translate-x-0 translate-y-0 flex-col gap-5 rounded-none border-l border-border p-6 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Quick Edit Inspector</DialogTitle>
            <DialogDescription>
              {editTarget?.subtitle ?? "Edit slot governed by issue #140."}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (!editTarget || !editDraft.trim()) return
              if (editTarget.kind === "material")
                props.onEditMaterial(editTarget.id, editDraft.trim())
              if (editTarget.kind === "question")
                props.onEditQuestion(editTarget.id, editDraft.trim())
              if (editTarget.kind === "answer")
                props.onEditAnswer(editTarget.id, editDraft.trim())
              setEditTarget(null)
            }}
            className="flex flex-1 flex-col gap-4"
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="vc-quick-edit">
                {editTarget?.kind === "answer" ? "Answer Text" : "Title"}
              </Label>
              <Textarea
                id="vc-quick-edit"
                value={editDraft}
                onChange={(event) => setEditDraft(event.target.value)}
                rows={6}
              />
            </div>
            <DialogFooter className="mt-auto">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!editDraft.trim()}>
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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
