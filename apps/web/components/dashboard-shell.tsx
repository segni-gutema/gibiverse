"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import {
  BookOpen,
  Menu,
  MessageSquareQuote,
  MessagesSquare,
  Plus,
  Settings,
} from "lucide-react"
import { Badge } from "@gibiverse/ui/components/badge"
import { Button } from "@gibiverse/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@gibiverse/ui/components/dialog"
import { cn } from "@gibiverse/ui/lib/utils"
import type { DashboardCounts } from "@gibiverse/shared/types"
import { StudentAvatar } from "@/components/header"
import { useSession } from "@/lib/auth-client"

export type { DashboardCounts }

type DashboardCountsContextValue = {
  counts: DashboardCounts | undefined
  setCounts: React.Dispatch<React.SetStateAction<DashboardCounts | undefined>>
}

const DashboardCountsContext = React.createContext<DashboardCountsContextValue>(
  {
    counts: undefined,
    setCounts: () => {},
  }
)

export function useDashboardCounts() {
  return React.useContext(DashboardCountsContext)
}

export type DashboardDestination =
  "materials" | "questions" | "answers" | "account"

function formatRoleLabel(role: string | null | undefined): string {
  if (!role) return "Student"
  return role.charAt(0).toUpperCase() + role.slice(1)
}

function getActiveDestination(
  pathname: string,
  tabParam: string | null
): DashboardDestination {
  if (pathname.startsWith("/dashboard/account")) {
    return "account"
  }
  if (tabParam === "questions") return "questions"
  if (tabParam === "answers") return "answers"
  return "materials"
}

export function DashboardShell({
  children,
  counts: countsProp,
  initialCounts,
}: {
  children: React.ReactNode
  counts?: DashboardCounts
  initialCounts?: DashboardCounts
}) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { data: session } = useSession()
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false)
  const resolvedPropCounts = countsProp ?? initialCounts
  const [liveCounts, setLiveCounts] = React.useState<
    DashboardCounts | undefined
  >(resolvedPropCounts)
  const [prevPropCounts, setPrevPropCounts] = React.useState<
    DashboardCounts | undefined
  >(resolvedPropCounts)
  if (resolvedPropCounts !== prevPropCounts) {
    setPrevPropCounts(resolvedPropCounts)
    if (resolvedPropCounts !== undefined) {
      setLiveCounts(resolvedPropCounts)
    }
  }
  const counts = liveCounts

  const contextValue = React.useMemo(
    () => ({ counts: liveCounts, setCounts: setLiveCounts }),
    [liveCounts]
  )

  const [prevLocationKey, setPrevLocationKey] = React.useState(
    `${pathname}?${searchParams.toString()}`
  )
  const locationKey = `${pathname}?${searchParams.toString()}`
  if (locationKey !== prevLocationKey) {
    setPrevLocationKey(locationKey)
    setMobileNavOpen(false)
  }

  const active = getActiveDestination(pathname, searchParams.get("tab"))

  const currentHeading =
    active === "account"
      ? "Account Settings"
      : active === "questions"
        ? "My Questions"
        : active === "answers"
          ? "My Answers"
          : "My Course Materials"

  const contributionLinks: Array<{
    id: "materials" | "questions" | "answers"
    label: string
    href: string
    count?: number
    icon: React.ComponentType<{ className?: string }>
  }> = [
    {
      id: "materials",
      label: "Course Materials",
      href: "/dashboard",
      count: counts?.materials,
      icon: BookOpen,
    },
    {
      id: "questions",
      label: "Questions",
      href: "/dashboard?tab=questions",
      count: counts?.questions,
      icon: MessageSquareQuote,
    },
    {
      id: "answers",
      label: "Answers",
      href: "/dashboard?tab=answers",
      count: counts?.answers,
      icon: MessagesSquare,
    },
  ]

  const sessionUser = session?.user as
    | {
        name?: string | null
        email?: string | null
        image?: string | null
        role?: string | null
      }
    | undefined

  return (
    <DashboardCountsContext.Provider value={contextValue}>
      <div className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        {/* Mobile Sticky Sub-Header + Slide-Over Drawer Trigger */}
        <div
          className="sticky top-16 z-30 -mx-4 flex items-center justify-between border-b border-border bg-background/95 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6 md:hidden"
          data-testid="dashboard-mobile-subheader"
        >
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open dashboard menu"
              data-testid="dashboard-mobile-menu-trigger"
            >
              <Menu data-icon="inline-start" />
              Menu
            </Button>
            <span className="text-sm font-semibold text-foreground">
              {currentHeading}
            </span>
          </div>
          <Badge variant="secondary" className="font-mono text-[11px]">
            /dashboard{active === "account" ? "/account" : ""}
          </Badge>
        </div>

        {/* Mobile Left Slide-Over Navigation Drawer */}
        <Dialog open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <DialogContent
            className="top-0 left-0 flex h-full max-w-xs translate-x-0 translate-y-0 flex-col gap-5 rounded-none border-r border-border p-5 sm:max-w-xs"
            data-testid="dashboard-mobile-drawer"
          >
            <DialogHeader>
              <DialogTitle>Dashboard Navigation</DialogTitle>
              <DialogDescription className="sr-only">
                Switch between your personal contributions and account settings.
              </DialogDescription>
            </DialogHeader>

            <div
              className="flex items-center gap-3 rounded-xl border border-border bg-card p-3"
              data-testid="dashboard-drawer-identity"
            >
              <StudentAvatar
                student={{
                  name: sessionUser?.name,
                  email: sessionUser?.email,
                  image: sessionUser?.image,
                }}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">
                  {sessionUser?.name || "Student"}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {formatRoleLabel(sessionUser?.role)}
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
              {contributionLinks.map((item) => {
                const isActive = active === item.id
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    className={cn(
                      "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-primary/10 font-semibold text-primary"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground"
                    )}
                    aria-current={isActive ? "page" : undefined}
                  >
                    <span className="flex items-center gap-2.5">
                      <item.icon className="size-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.count !== undefined ? (
                      <Badge
                        variant="secondary"
                        className="font-mono text-[11px]"
                        data-testid={`dashboard-drawer-count-${item.id}`}
                      >
                        {item.count}
                      </Badge>
                    ) : null}
                  </Link>
                )
              })}

              <div className="my-2 border-t border-border" />

              <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Settings
              </p>
              <Link
                href="/dashboard/account"
                onClick={() => setMobileNavOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active === "account"
                    ? "bg-primary/10 font-semibold text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
                aria-current={active === "account" ? "page" : undefined}
              >
                <Settings className="size-4" />
                <span>Account Settings</span>
              </Link>
            </nav>

            <div
              className="flex flex-col gap-2 border-t border-border pt-4"
              data-testid="dashboard-quick-create"
            >
              <p className="px-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Quick Create
              </p>
              <Button
                variant="outline"
                size="sm"
                className="justify-start"
                nativeButton={false}
                render={
                  <Link
                    href="/course-materials/upload"
                    onClick={() => setMobileNavOpen(false)}
                  />
                }
              >
                <Plus data-icon="inline-start" />
                Upload Course Material
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="justify-start"
                nativeButton={false}
                render={
                  <Link
                    href="/questions/ask"
                    onClick={() => setMobileNavOpen(false)}
                  />
                }
              >
                <Plus data-icon="inline-start" />
                Ask Question
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <div className="flex flex-col gap-6 pt-6 md:flex-row md:gap-8">
          {/* Desktop Borderless Left Rail (w-52) */}
          <aside
            className="hidden w-52 shrink-0 md:block"
            aria-label="Dashboard navigation"
            data-testid="dashboard-desktop-rail"
          >
            <nav className="sticky top-24 flex flex-col gap-5">
              <div className="flex flex-col gap-1">
                <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Contributions
                </p>
                {contributionLinks.map((item) => {
                  const isActive = active === item.id
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      className={cn(
                        "flex items-center justify-between rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                        isActive
                          ? "bg-primary/10 font-semibold text-primary"
                          : "text-muted-foreground hover:bg-accent hover:text-foreground"
                      )}
                      aria-current={isActive ? "page" : undefined}
                    >
                      <span className="flex items-center gap-2.5">
                        <item.icon className="size-4" />
                        <span>{item.label}</span>
                      </span>
                      {item.count !== undefined ? (
                        <Badge
                          variant="secondary"
                          className="font-mono text-[11px]"
                          data-testid={`dashboard-rail-count-${item.id}`}
                        >
                          {item.count}
                        </Badge>
                      ) : null}
                    </Link>
                  )
                })}
              </div>

              <div className="flex flex-col gap-1 border-t border-border pt-4">
                <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Settings
                </p>
                <Link
                  href="/dashboard/account"
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                    active === "account"
                      ? "bg-primary/10 font-semibold text-primary"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  )}
                  aria-current={active === "account" ? "page" : undefined}
                >
                  <Settings className="size-4" />
                  <span>Account Settings</span>
                </Link>
              </div>
            </nav>
          </aside>

          <section className="min-w-0 flex-1">{children}</section>
        </div>
      </div>
    </DashboardCountsContext.Provider>
  )
}
