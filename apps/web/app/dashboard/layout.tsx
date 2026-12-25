import * as React from "react"
import type { DashboardCounts } from "@gibiverse/shared/types"
import { DashboardShell } from "@/components/dashboard-shell"
import { getServerClient } from "@/lib/server-api-client"

export const dynamic = "force-dynamic"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  let initialCounts: DashboardCounts | undefined

  try {
    const client = await getServerClient()
    const res = await client.api.dashboard.counts.$get().catch(() => null)
    if (res?.ok) {
      const data = (await res.json()) as Partial<DashboardCounts>
      if (
        typeof data.materials === "number" &&
        typeof data.questions === "number" &&
        typeof data.answers === "number"
      ) {
        initialCounts = {
          materials: data.materials,
          questions: data.questions,
          answers: data.answers,
        }
      }
    }
  } catch {
    // Allow shell to render cleanly even if initial count lookup fails.
  }

  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-muted-foreground sm:px-6 lg:px-8">
          Loading dashboard…
        </div>
      }
    >
      <DashboardShell initialCounts={initialCounts}>{children}</DashboardShell>
    </React.Suspense>
  )
}
