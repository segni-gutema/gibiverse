"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  GraduationCap,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Link2Off,
} from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import { resetPassword } from "@/lib/auth-client"

function ResetPasswordForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get("token")
  const errorParam = searchParams.get("error")

  const [newPassword, setNewPassword] = React.useState("")
  const [isLoading, setIsLoading] = React.useState(false)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [resetComplete, setResetComplete] = React.useState(false)

  const isInvalidToken = errorParam === "INVALID_TOKEN" || !token

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (!token) {
      setErrorMessage("This password reset link is invalid or has expired.")
      return
    }

    if (newPassword.length < 8) {
      setErrorMessage("Password must be at least 8 characters long.")
      return
    }

    setIsLoading(true)
    try {
      const result = await resetPassword({
        newPassword,
        token,
      })

      if (result?.error) {
        setErrorMessage(
          result.error.message ||
            "Failed to reset password. The link may be invalid or expired."
        )
      } else {
        setResetComplete(true)
        router.replace("/sign-in?reset=success")
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "An unexpected error occurred."
      setErrorMessage(message)
    } finally {
      setIsLoading(false)
    }
  }

  if (isInvalidToken) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col justify-center px-4 py-12 sm:px-6">
        <div className="mb-8 flex flex-col items-center space-y-2 text-center">
          <div className="flex size-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive shadow-sm">
            <Link2Off className="size-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Reset link invalid or expired
          </h1>
          <p className="text-sm text-muted-foreground">
            This password reset link is no longer valid. Reset links expire
            after 1 hour and can only be used once.
          </p>
        </div>

        <div className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm">
          <Button
            render={<Link href="/forgot-password" />}
            nativeButton={false}
            className="w-full"
          >
            Request a new reset link
          </Button>
          <Button
            render={<Link href="/sign-in" />}
            nativeButton={false}
            variant="outline"
            className="w-full"
          >
            Back to Sign In
          </Button>
        </div>
      </div>
    )
  }

  if (resetComplete) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col justify-center px-4 py-12 sm:px-6">
        <div className="mb-8 flex flex-col items-center space-y-2 text-center">
          <div className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <CheckCircle2 className="size-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Password reset
          </h1>
          <p className="text-sm text-muted-foreground">
            Your password has been updated. Redirecting you to sign in…
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
          <Button
            render={<Link href="/sign-in?reset=success" />}
            nativeButton={false}
            className="w-full"
          >
            Go to Sign In
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col justify-center px-4 py-12 sm:px-6">
      <div className="mb-8 flex flex-col items-center space-y-2 text-center">
        <div className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
          <GraduationCap className="size-7" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Reset password
        </h1>
        <p className="text-sm text-muted-foreground">
          Enter a new password for Gibiverse
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
        {errorMessage && (
          <div
            className="mb-4 flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
            role="alert"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="new-password"
              className="mb-1 block text-sm font-medium text-foreground"
            >
              New password
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring focus:outline-none"
            />
          </div>

          <Button
            type="submit"
            className="w-full font-medium"
            disabled={isLoading}
          >
            {isLoading ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : null}
            Reset password
          </Button>
        </form>
      </div>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Remember your password?{" "}
        <Link
          href="/sign-in"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Sign In
        </Link>
      </p>
    </div>
  )
}

export default function ResetPasswordPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="size-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <ResetPasswordForm />
    </React.Suspense>
  )
}
