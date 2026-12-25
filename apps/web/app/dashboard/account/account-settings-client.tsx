"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Mail,
  ShieldAlert,
  Unlink,
  UserCheck,
} from "lucide-react"
import {
  changePasswordSchema,
  deleteAccountPasswordSchema,
  setPasswordSchema,
  updateNameSchema,
} from "@gibiverse/shared/validation"
import { client } from "@gibiverse/api-client"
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
import {
  authClient,
  changePassword,
  deleteUser,
  linkSocial,
  listAccounts,
  unlinkAccount,
  useSession,
} from "@/lib/auth-client"

type LinkedAccount = {
  id: string
  providerId: string
  accountId?: string
}

type StatusNotice = {
  kind: "success" | "error"
  message: string
}

function getOAuthErrorMessage(code: string | null): string | null {
  if (!code) return null
  if (code === "email_doesnt_match" || code === "email_does_not_match") {
    return "The Google account email must match your Gibiverse email address."
  }
  if (code === "account_already_linked_to_different_user") {
    return "This Google account is already linked to a different Gibiverse account."
  }
  return "Could not link Google account. Please try again."
}

function NoticeBanner({
  notice,
  testId,
}: {
  notice: StatusNotice | null
  testId?: string
}) {
  if (!notice) return null
  const isError = notice.kind === "error"
  return (
    <div
      role={isError ? "alert" : "status"}
      data-testid={testId}
      className={
        isError
          ? "flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          : "flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-primary"
      }
    >
      {isError ? (
        <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
      ) : (
        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />
      )}
      <span>{notice.message}</span>
    </div>
  )
}

export function AccountSettingsClient() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { data: session, isPending: sessionPending, refetch } = useSession()

  const user = session?.user

  // Identity state
  const [nameInput, setNameInput] = React.useState(user?.name ?? "")
  const [prevUserName, setPrevUserName] = React.useState(user?.name ?? "")
  if ((user?.name ?? "") !== prevUserName) {
    setPrevUserName(user?.name ?? "")
    setNameInput(user?.name ?? "")
  }
  const [identityBusy, setIdentityBusy] = React.useState(false)
  const [identityNotice, setIdentityNotice] =
    React.useState<StatusNotice | null>(null)

  // Linked accounts state
  const [accounts, setAccounts] = React.useState<LinkedAccount[]>([])
  const [accountsLoading, setAccountsLoading] = React.useState(true)
  const [accountsError, setAccountsError] = React.useState<string | null>(null)

  const fetchLinkedAccounts = React.useCallback(async () => {
    setAccountsLoading(true)
    setAccountsError(null)
    try {
      const result = await listAccounts()
      if (result.error) {
        setAccountsError(
          result.error.message || "Could not load linked sign-in methods."
        )
        setAccounts([])
      } else {
        setAccounts(
          Array.isArray(result.data)
            ? result.data.map((item) => ({
                id: item.id,
                providerId: item.providerId,
                accountId: item.accountId,
              }))
            : []
        )
      }
    } catch {
      setAccountsError("Could not load linked sign-in methods.")
      setAccounts([])
    } finally {
      setAccountsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    if (!user?.id) return
    let active = true
    void listAccounts()
      .then((result) => {
        if (!active) return
        if (result.error) {
          setAccountsError(
            result.error.message || "Could not load linked sign-in methods."
          )
          setAccounts([])
        } else {
          setAccountsError(null)
          setAccounts(
            Array.isArray(result.data)
              ? result.data.map((item) => ({
                  id: item.id,
                  providerId: item.providerId,
                  accountId: item.accountId,
                }))
              : []
          )
        }
      })
      .catch(() => {
        if (!active) return
        setAccountsError("Could not load linked sign-in methods.")
        setAccounts([])
      })
      .finally(() => {
        if (active) {
          setAccountsLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [user?.id])

  const hasPassword = accounts.some((item) => item.providerId === "credential")
  const googleAccount = accounts.find((item) => item.providerId === "google")
  const hasGoogleLinked = Boolean(googleAccount)

  // Password form state
  const [currentPassword, setCurrentPassword] = React.useState("")
  const [newPassword, setNewPassword] = React.useState("")
  const [confirmPassword, setConfirmPassword] = React.useState("")
  const [passwordBusy, setPasswordBusy] = React.useState(false)
  const [passwordNotice, setPasswordNotice] =
    React.useState<StatusNotice | null>(null)

  // Google link/unlink state
  const [googleBusy, setGoogleBusy] = React.useState(false)
  const oauthErrorMessage = getOAuthErrorMessage(searchParams.get("error"))
  const [googleNotice, setGoogleNotice] = React.useState<StatusNotice | null>(
    oauthErrorMessage ? { kind: "error", message: oauthErrorMessage } : null
  )

  // Delete account modal state
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false)
  const [deletePassword, setDeletePassword] = React.useState("")
  const [deleteBusy, setDeleteBusy] = React.useState(false)
  const [deleteError, setDeleteError] = React.useState<string | null>(null)
  const [deleteEmailSent, setDeleteEmailSent] = React.useState(false)

  function handleOpenDeleteDialog() {
    setDeletePassword("")
    setDeleteError(null)
    setDeleteEmailSent(false)
    setDeleteDialogOpen(true)
  }

  async function handleIdentitySubmit(event: React.FormEvent) {
    event.preventDefault()
    setIdentityNotice(null)

    const parsed = updateNameSchema.safeParse({ name: nameInput })
    if (!parsed.success) {
      setIdentityNotice({
        kind: "error",
        message: parsed.error.issues[0]?.message ?? "Invalid display name.",
      })
      return
    }

    setIdentityBusy(true)
    try {
      const result = await authClient.updateUser({ name: parsed.data.name })
      if (result.error) {
        setIdentityNotice({
          kind: "error",
          message: result.error.message || "Could not update display name.",
        })
      } else {
        setIdentityNotice({
          kind: "success",
          message: "Display name updated.",
        })
        await refetch()
        router.refresh()
      }
    } catch (error) {
      setIdentityNotice({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Could not update display name.",
      })
    } finally {
      setIdentityBusy(false)
    }
  }

  async function handlePasswordSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPasswordNotice(null)

    if (newPassword !== confirmPassword) {
      setPasswordNotice({
        kind: "error",
        message: "New password and confirmation do not match.",
      })
      return
    }

    if (hasPassword) {
      const parsed = changePasswordSchema.safeParse({
        currentPassword,
        newPassword,
      })
      if (!parsed.success) {
        setPasswordNotice({
          kind: "error",
          message: parsed.error.issues[0]?.message ?? "Invalid password input.",
        })
        return
      }

      setPasswordBusy(true)
      try {
        const result = await changePassword({
          currentPassword: parsed.data.currentPassword,
          newPassword: parsed.data.newPassword,
          revokeOtherSessions: false,
        })
        if (result.error) {
          setPasswordNotice({
            kind: "error",
            message: result.error.message || "Could not change password.",
          })
        } else {
          setCurrentPassword("")
          setNewPassword("")
          setConfirmPassword("")
          setPasswordNotice({
            kind: "success",
            message: "Password updated successfully.",
          })
        }
      } catch (error) {
        setPasswordNotice({
          kind: "error",
          message:
            error instanceof Error
              ? error.message
              : "Could not change password.",
        })
      } finally {
        setPasswordBusy(false)
      }
    } else {
      const parsed = setPasswordSchema.safeParse({ newPassword })
      if (!parsed.success) {
        setPasswordNotice({
          kind: "error",
          message: parsed.error.issues[0]?.message ?? "Invalid password.",
        })
        return
      }

      setPasswordBusy(true)
      try {
        const res = await client.api.account["set-password"].$post({
          json: { newPassword: parsed.data.newPassword },
        })
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as {
            error?: string
          } | null
          setPasswordNotice({
            kind: "error",
            message: body?.error || "Could not set password.",
          })
        } else {
          setNewPassword("")
          setConfirmPassword("")
          setPasswordNotice({
            kind: "success",
            message:
              "Password set. You can now sign in with email and password or unlink Google.",
          })
          await fetchLinkedAccounts()
        }
      } catch (error) {
        setPasswordNotice({
          kind: "error",
          message:
            error instanceof Error ? error.message : "Could not set password.",
        })
      } finally {
        setPasswordBusy(false)
      }
    }
  }

  async function handleLinkGoogle() {
    setGoogleNotice(null)
    setGoogleBusy(true)
    try {
      const result = await linkSocial({
        provider: "google",
        callbackURL: "/dashboard/account",
        errorCallbackURL: "/dashboard/account",
      })
      if (result.error) {
        setGoogleNotice({
          kind: "error",
          message: result.error.message || "Could not link Google account.",
        })
        setGoogleBusy(false)
      }
    } catch (error) {
      setGoogleNotice({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Could not link Google account.",
      })
      setGoogleBusy(false)
    }
  }

  async function handleUnlinkGoogle() {
    if (!googleAccount || !hasPassword) return
    setGoogleNotice(null)
    setGoogleBusy(true)
    try {
      const result = await unlinkAccount({ accountId: googleAccount.id })
      if (result.error) {
        setGoogleNotice({
          kind: "error",
          message: result.error.message || "Could not unlink Google account.",
        })
      } else {
        setGoogleNotice({
          kind: "success",
          message: "Google account unlinked.",
        })
        await fetchLinkedAccounts()
      }
    } catch (error) {
      setGoogleNotice({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Could not unlink Google account.",
      })
    } finally {
      setGoogleBusy(false)
    }
  }

  async function handleConfirmPasswordDelete(event: React.FormEvent) {
    event.preventDefault()
    setDeleteError(null)

    const parsed = deleteAccountPasswordSchema.safeParse({
      password: deletePassword,
    })
    if (!parsed.success) {
      setDeleteError(
        parsed.error.issues[0]?.message ?? "Current password is required."
      )
      return
    }

    setDeleteBusy(true)
    try {
      const result = await deleteUser({
        password: parsed.data.password,
        callbackURL: "/",
      })
      if (result.error) {
        setDeleteError(
          result.error.message || "Could not verify password or delete account."
        )
        setDeleteBusy(false)
        return
      }
      setDeleteDialogOpen(false)
      await refetch()
      router.push("/")
      router.refresh()
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Could not delete account."
      )
      setDeleteBusy(false)
    }
  }

  async function handleSendDeleteEmail() {
    setDeleteError(null)
    setDeleteBusy(true)
    try {
      const result = await deleteUser({
        callbackURL: "/",
      })
      if (result.error) {
        setDeleteError(
          result.error.message || "Could not send verification email."
        )
      } else {
        setDeleteEmailSent(true)
      }
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : "Could not send verification email."
      )
    } finally {
      setDeleteBusy(false)
    }
  }

  if (sessionPending) {
    return (
      <div className="flex max-w-2xl items-center gap-2 py-8 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        <span>Loading account settings…</span>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="max-w-2xl rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
        You must be signed in to manage account settings.
      </div>
    )
  }

  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Account Settings
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage your display name, password, Google sign-in, and account
          deletion.
        </p>
      </div>

      {/* 1. Identity */}
      <form
        onSubmit={(event) => void handleIdentitySubmit(event)}
        className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5"
        data-testid="account-identity-section"
      >
        <div className="flex items-center gap-2">
          <UserCheck className="size-4 text-muted-foreground" />
          <h2 className="text-base font-semibold text-foreground">Identity</h2>
        </div>

        <NoticeBanner notice={identityNotice} testId="identity-notice" />

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="account-display-name">Display Name</Label>
            <Input
              id="account-display-name"
              value={nameInput}
              onChange={(event) => setNameInput(event.target.value)}
              placeholder="Your display name"
              disabled={identityBusy}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="account-email">Email</Label>
            <Input
              id="account-email"
              value={user.email}
              disabled
              readOnly
              className="bg-muted/50"
            />
            <p className="text-xs text-muted-foreground">
              Email addresses cannot be changed.
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            type="submit"
            size="sm"
            disabled={identityBusy || nameInput.trim() === user.name}
          >
            {identityBusy ? (
              <Loader2 className="animate-spin" data-icon="inline-start" />
            ) : null}
            Save Name
          </Button>
        </div>
      </form>

      {/* 2. Password Management */}
      <form
        onSubmit={(event) => void handlePasswordSubmit(event)}
        className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5"
        data-testid="account-password-section"
      >
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <KeyRound className="size-4 text-muted-foreground" />
            <h2 className="text-base font-semibold text-foreground">
              {accountsLoading
                ? "Password Management"
                : hasPassword
                  ? "Change Password"
                  : "Set Password"}
            </h2>
          </div>
          <p className="text-xs text-muted-foreground">
            {accountsLoading
              ? "Checking sign-in methods…"
              : hasPassword
                ? "Update the password used for email and password sign-in."
                : "Set a password so you can also sign in with email and unlink Google."}
          </p>
        </div>

        {accountsError ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <span>{accountsError}</span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => void fetchLinkedAccounts()}
            >
              Retry
            </Button>
          </div>
        ) : null}

        <NoticeBanner notice={passwordNotice} testId="password-notice" />

        {!accountsLoading && !accountsError ? (
          <>
            {hasPassword ? (
              <div className="flex flex-col gap-2">
                <Label htmlFor="account-current-password">
                  Current Password
                </Label>
                <Input
                  id="account-current-password"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  disabled={passwordBusy}
                />
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="account-new-password">New Password</Label>
                <Input
                  id="account-new-password"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  disabled={passwordBusy}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="account-confirm-password">
                  Confirm Password
                </Label>
                <Input
                  id="account-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  disabled={passwordBusy}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={passwordBusy}>
                {passwordBusy ? (
                  <Loader2 className="animate-spin" data-icon="inline-start" />
                ) : null}
                {hasPassword ? "Update Password" : "Set Password"}
              </Button>
            </div>
          </>
        ) : null}
      </form>

      {/* 3. Google Sign-In */}
      <div
        className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5"
        data-testid="account-google-section"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold text-foreground">
              Google Sign-In
            </h2>
            <p className="text-xs text-muted-foreground">
              {accountsLoading
                ? "Checking Google link status…"
                : hasGoogleLinked
                  ? `Linked to ${user.email}`
                  : "Link your Google account matching your Gibiverse email."}
            </p>
          </div>
          {!accountsLoading && !accountsError ? (
            hasGoogleLinked ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!hasPassword || googleBusy}
                onClick={() => void handleUnlinkGoogle()}
                data-testid="unlink-google-button"
              >
                <Unlink data-icon="inline-start" />
                Unlink Google
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={googleBusy}
                onClick={() => void handleLinkGoogle()}
                data-testid="link-google-button"
              >
                <Link2 data-icon="inline-start" />
                Link Google
              </Button>
            )
          ) : null}
        </div>

        <NoticeBanner notice={googleNotice} testId="google-notice" />

        {!accountsLoading &&
        !accountsError &&
        hasGoogleLinked &&
        !hasPassword ? (
          <p
            className="text-xs text-muted-foreground"
            data-testid="unlink-google-lockout-note"
          >
            Set a password first before unlinking Google so you cannot lock
            yourself out.
          </p>
        ) : null}
      </div>

      {/* 4. Danger Zone */}
      <div
        className="flex flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-5"
        data-testid="account-danger-section"
      >
        <div className="flex items-center gap-2 text-destructive">
          <ShieldAlert className="size-4" />
          <h2 className="text-base font-semibold">Danger Zone</h2>
        </div>
        <p className="text-xs text-muted-foreground">
          Deleting your account removes your login credentials while anonymizing
          your Course Materials, Questions, and Answers as{" "}
          <span className="font-medium text-foreground">Deleted User</span>.
        </p>
        <div>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={accountsLoading}
            onClick={handleOpenDeleteDialog}
            data-testid="open-delete-account-button"
          >
            Delete Account
          </Button>
        </div>
      </div>

      {/* Conditional Account Deletion Dialog */}
      <Dialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (!deleteBusy) {
            setDeleteDialogOpen(open)
          }
        }}
      >
        <DialogContent
          className="sm:max-w-md"
          data-testid="delete-account-dialog"
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="size-4" />
              <span>Delete Account</span>
            </DialogTitle>
            <DialogDescription>
              Your login credentials, sessions, and linked sign-in methods will
              be permanently removed. Your Course Materials, Questions, and
              Answers stay published as{" "}
              <span className="font-medium text-foreground">Deleted User</span>.
            </DialogDescription>
          </DialogHeader>

          {hasPassword ? (
            <form
              onSubmit={(event) => void handleConfirmPasswordDelete(event)}
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col gap-2">
                <Label htmlFor="delete-account-password">
                  Confirm Current Password
                </Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="delete-account-password"
                    type="password"
                    autoComplete="current-password"
                    value={deletePassword}
                    onChange={(event) => setDeletePassword(event.target.value)}
                    placeholder="Enter your password"
                    className="pl-9"
                    disabled={deleteBusy}
                  />
                </div>
              </div>

              {deleteError ? (
                <p
                  className="text-xs text-destructive"
                  role="alert"
                  data-testid="delete-account-error"
                >
                  {deleteError}
                </p>
              ) : null}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={deleteBusy}
                  onClick={() => setDeleteDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={deleteBusy || !deletePassword.trim()}
                  data-testid="confirm-delete-account-button"
                >
                  {deleteBusy ? (
                    <Loader2
                      className="animate-spin"
                      data-icon="inline-start"
                    />
                  ) : null}
                  Delete My Account
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
                <Mail className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  Because your account uses Google sign-in without a password,
                  we will send a confirmation link to{" "}
                  <span className="font-medium text-foreground">
                    {user.email}
                  </span>{" "}
                  before deleting your account.
                </span>
              </div>

              {deleteEmailSent ? (
                <p
                  className="rounded-md bg-primary/10 px-3 py-2 text-xs font-medium text-primary"
                  role="status"
                  data-testid="delete-account-email-sent"
                >
                  Verification email sent to {user.email}. Click the link in
                  your inbox to confirm account deletion.
                </p>
              ) : null}

              {deleteError ? (
                <p
                  className="text-xs text-destructive"
                  role="alert"
                  data-testid="delete-account-error"
                >
                  {deleteError}
                </p>
              ) : null}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={deleteBusy}
                  onClick={() => setDeleteDialogOpen(false)}
                >
                  {deleteEmailSent ? "Close" : "Cancel"}
                </Button>
                {!deleteEmailSent ? (
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={deleteBusy}
                    onClick={() => void handleSendDeleteEmail()}
                    data-testid="send-delete-verification-button"
                  >
                    {deleteBusy ? (
                      <Loader2
                        className="animate-spin"
                        data-icon="inline-start"
                      />
                    ) : null}
                    Send Verification Email
                  </Button>
                ) : null}
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
