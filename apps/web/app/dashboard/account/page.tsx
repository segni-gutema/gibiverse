import * as React from "react"
import { AccountSettingsClient } from "./account-settings-client"

export const dynamic = "force-dynamic"

export default function AccountSettingsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="max-w-2xl py-8 text-sm text-muted-foreground">
          Loading account settings…
        </div>
      }
    >
      <AccountSettingsClient />
    </React.Suspense>
  )
}
