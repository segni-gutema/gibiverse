import * as React from "react"
import { DashboardShell } from "@/components/dashboard-shell"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-muted-foreground sm:px-6 lg:px-8">
          Loading dashboard…
        </div>
      }
    >
      <DashboardShell>{children}</DashboardShell>
    </React.Suspense>
  )
}
