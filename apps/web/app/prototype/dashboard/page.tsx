// Three radically different layout/navigation variants for the private User Dashboard (/dashboard & /dashboard/account), switchable via ?variant=.
"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  PrototypeSwitcher,
  type PrototypeVariantOption,
} from "@/components/prototype-switcher"
import {
  INITIAL_ANSWERS,
  INITIAL_MATERIALS,
  INITIAL_QUESTIONS,
  INITIAL_USER_STATE,
  type ContributionTab,
  type DashboardSection,
  type PrototypeAccountMode,
} from "./mock-data"
import { VariantA } from "./variant-a"
import { VariantB } from "./variant-b"
import { VariantC } from "./variant-c"
import { VariantHybrid } from "./variant-hybrid"

const VARIANTS: PrototypeVariantOption[] = [
  { key: "Hybrid", name: "Agreed Hybrid (B + A)" },
  { key: "A", name: "Contained Rail + Tabs" },
  { key: "B", name: "Direct Rail + Card Grid" },
  { key: "C", name: "Collapsible Edge Rail + Stream" },
]

function DashboardPrototypeShell() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const rawVariant = searchParams.get("variant") ?? "Hybrid"
  const variant = VARIANTS.some((v) => v.key === rawVariant)
    ? rawVariant
    : "Hybrid"

  const rawSection = searchParams.get("section")
  const section: DashboardSection =
    rawSection === "account" ? "account" : "contributions"

  const rawTab = searchParams.get("tab")
  const contributionTab: ContributionTab =
    rawTab === "questions" || rawTab === "answers" ? rawTab : "materials"

  const [user, setUser] = React.useState(INITIAL_USER_STATE)
  const [materials, setMaterials] = React.useState(INITIAL_MATERIALS)
  const [questions, setQuestions] = React.useState(INITIAL_QUESTIONS)
  const [answers, setAnswers] = React.useState(INITIAL_ANSWERS)
  const [lastActionNotice, setLastActionNotice] = React.useState<string | null>(
    null
  )

  const updateParams = React.useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString())
      if (!params.has("variant")) {
        params.set("variant", variant)
      }
      for (const [key, value] of Object.entries(updates)) {
        if (value === null) {
          params.delete(key)
        } else {
          params.set(key, value)
        }
      }
      router.replace(`${pathname}?${params.toString()}`, { scroll: false })
    },
    [pathname, router, searchParams, variant]
  )

  const handleNavigateSection = (
    nextSection: DashboardSection,
    nextTab?: ContributionTab
  ) => {
    updateParams({
      section: nextSection,
      tab:
        nextSection === "contributions" ? (nextTab ?? contributionTab) : null,
    })
  }

  const handleNavigateTab = (nextTab: ContributionTab) => {
    updateParams({ section: "contributions", tab: nextTab })
  }

  const handleSwitchAccountMode = (mode: PrototypeAccountMode) => {
    setUser((prev) => ({
      ...prev,
      accountMode: mode,
      hasPassword: mode === "credential" || mode === "both",
      hasGoogleLinked: mode === "google-only" || mode === "both",
    }))
    setLastActionNotice(`Simulated sign-in state switched to "${mode}".`)
  }

  const handleResetAll = () => {
    setUser(INITIAL_USER_STATE)
    setMaterials(INITIAL_MATERIALS)
    setQuestions(INITIAL_QUESTIONS)
    setAnswers(INITIAL_ANSWERS)
    setLastActionNotice(null)
  }

  const sharedProps = {
    section,
    contributionTab,
    onNavigateSection: handleNavigateSection,
    onNavigateTab: handleNavigateTab,
    user,
    materials,
    questions,
    answers,
    onEditMaterial: (id: string, title: string) => {
      setMaterials((prev) =>
        prev.map((item) => (item.id === id ? { ...item, title } : item))
      )
      setLastActionNotice(`Updated Course Material title to "${title}".`)
    },
    onDeleteMaterial: (id: string) => {
      setMaterials((prev) => prev.filter((item) => item.id !== id))
      setLastActionNotice("Removed Course Material from prototype list.")
    },
    onEditQuestion: (id: string, title: string) => {
      setQuestions((prev) =>
        prev.map((item) => (item.id === id ? { ...item, title } : item))
      )
      setLastActionNotice(`Updated Question title to "${title}".`)
    },
    onDeleteQuestion: (id: string) => {
      setQuestions((prev) => prev.filter((item) => item.id !== id))
      setLastActionNotice("Removed Question from prototype list.")
    },
    onEditAnswer: (id: string, excerpt: string) => {
      setAnswers((prev) =>
        prev.map((item) => (item.id === id ? { ...item, excerpt } : item))
      )
      setLastActionNotice("Updated Answer text in prototype state.")
    },
    onDeleteAnswer: (id: string) => {
      setAnswers((prev) => prev.filter((item) => item.id !== id))
      setLastActionNotice("Removed Answer from prototype list.")
    },
    onUpdateUserName: (name: string) => {
      setUser((prev) => ({ ...prev, name }))
      setLastActionNotice(`Display name updated to "${name}".`)
    },
    onSetOrChangePassword: (mode: "set" | "change") => {
      setUser((prev) => ({
        ...prev,
        hasPassword: true,
        accountMode: prev.hasGoogleLinked ? "both" : "credential",
      }))
      setLastActionNotice(
        mode === "set"
          ? "Password set! Google Unlink is now unlocked."
          : "Password changed (demo)."
      )
    },
    onToggleGoogleLink: () => {
      setUser((prev) => {
        const nextLinked = !prev.hasGoogleLinked
        return {
          ...prev,
          hasGoogleLinked: nextLinked,
          accountMode: nextLinked
            ? prev.hasPassword
              ? "both"
              : "google-only"
            : "credential",
        }
      })
      setLastActionNotice("Updated Google OAuth link state (demo).")
    },
    onSwitchAccountMode: handleSwitchAccountMode,
    onResetAll: handleResetAll,
    onSimulateDeleteAccount: () => {
      setLastActionNotice(
        'Simulated account deletion: User deleted, contributions preserved under "Deleted User".'
      )
    },
    lastActionNotice,
  }

  return (
    <>
      {variant === "Hybrid" && <VariantHybrid {...sharedProps} />}
      {variant === "A" && <VariantA {...sharedProps} />}
      {variant === "B" && <VariantB {...sharedProps} />}
      {variant === "C" && <VariantC {...sharedProps} />}
      <PrototypeSwitcher variants={VARIANTS} current={variant} />
    </>
  )
}

export default function DashboardPrototypePage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-muted-foreground">
          Loading dashboard prototype...
        </div>
      }
    >
      <DashboardPrototypeShell />
    </React.Suspense>
  )
}
