"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  GraduationCap,
  Loader2,
  AlertCircle,
  CheckCircle2,
  MailWarning,
} from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import { sendVerificationEmail, signIn, useSession } from "@/lib/auth-client"
import { GoogleAuthButton } from "@/components/google-auth-button"

const RESEND_COOLDOWN_SECONDS = 60

function SignInForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const callbackUrl = searchParams.get("callbackUrl") || "/"
  const resetSuccess = searchParams.get("reset") === "success"

  const { data: session, isPending: isSessionPending } = useSession()

  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [isLoading, setIsLoading] = React.useState(false)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [needsVerification, setNeedsVerification] = React.useState(false)
  const [isResending, setIsResending] = React.useState(false)
  const [resendMessage, setResendMessage] = React.useState<string | null>(null)
  const [cooldown, setCooldown] = React.useState(0)

  // Redirect to home if already authenticated
  React.useEffect(() => {
    if (!isSessionPending && session?.user) {
      router.replace("/")
    }
  }, [session, isSessionPending, router])

  React.useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setNeedsVerification(false)
    setResendMessage(null)

    if (!email || !password) {
      setErrorMessage("Please enter both email and password.")
      return
    }

    setIsLoading(true)
    try {
      const result = await signIn.email({
        email: email.trim(),
        password,
        callbackURL: callbackUrl,
      })

      if (result?.error) {
        if (result.error.code === "EMAIL_NOT_VERIFIED") {
          setNeedsVerification(true)
          setErrorMessage(
            "Please verify your email address before signing in. We sent a new verification link to your inbox."
          )
          setCooldown(RESEND_COOLDOWN_SECONDS)
        } else {
          setErrorMessage(
            result.error.message ||
              "Failed to sign in. Please verify your credentials."
          )
        }
      } else {
        router.push(callbackUrl)
        router.refresh()
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "An unexpected error occurred."
      setErrorMessage(message)
    } finally {
      setIsLoading(false)
    }
  }

  const handleResendVerification = async () => {
    const targetEmail = email.trim()
    if (!targetEmail || cooldown > 0 || isResending) return
    setIsResending(true)
    setResendMessage(null)
    try {
      const result = await sendVerificationEmail({
        email: targetEmail,
        callbackURL: callbackUrl,
      })
      if (result?.error) {
        setErrorMessage(
          result.error.message || "Failed to resend verification email."
        )
      } else {
        setResendMessage(`Verification email resent to ${targetEmail}.`)
        setCooldown(RESEND_COOLDOWN_SECONDS)
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to resend verification email."
      setErrorMessage(message)
    } finally {
      setIsResending(false)
    }
  }

  if (isSessionPending) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="size-8 animate-spin text-muted-foreground" />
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
          Sign in to Gibiverse
        </h1>
        <p className="text-sm text-muted-foreground">
          Access your university academic course materials and course Q&amp;A
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
        {resetSuccess && !errorMessage && (
          <div
            className="mb-4 flex items-center gap-2 rounded-lg bg-primary/10 p-3 text-sm text-primary"
            role="status"
          >
            <CheckCircle2 className="size-4 shrink-0" />
            <span>
              Your password has been reset. Please sign in with your new
              password.
            </span>
          </div>
        )}

        {errorMessage && (
          <div
            className="mb-4 space-y-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
            role="alert"
          >
            <div className="flex items-start gap-2">
              {needsVerification ? (
                <MailWarning className="mt-0.5 size-4 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
              )}
              <span>{errorMessage}</span>
            </div>
            {needsVerification && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full border-destructive/30 bg-background text-foreground hover:bg-muted"
                disabled={cooldown > 0 || isResending}
                onClick={handleResendVerification}
              >
                {isResending ? (
                  <Loader2 className="mr-2 size-3.5 animate-spin" />
                ) : null}
                {cooldown > 0
                  ? `Resend verification email (${cooldown}s)`
                  : "Resend verification email"}
              </Button>
            )}
          </div>
        )}

        {resendMessage && (
          <div
            className="mb-4 flex items-center gap-2 rounded-lg bg-primary/10 p-3 text-sm text-primary"
            role="status"
          >
            <CheckCircle2 className="size-4 shrink-0" />
            <span>{resendMessage}</span>
          </div>
        )}

        {/* Google OAuth One-Click */}
        <GoogleAuthButton
          callbackUrl={callbackUrl}
          text="Continue with Google"
          disabled={isLoading}
          onError={setErrorMessage}
          testId="google-signin-button"
        />

        <div className="relative mb-5">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-border" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-card px-2 text-muted-foreground">
              Or continue with email
            </span>
          </div>
        </div>

        {/* Email & Password Form */}
        <form onSubmit={handleEmailSignIn} className="space-y-4">
          <div>
            <label
              htmlFor="email"
              className="mb-1 block text-sm font-medium text-foreground"
            >
              Email address
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@university.edu"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="password"
                className="block text-sm font-medium text-foreground"
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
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
            Sign In
          </Button>
        </form>
      </div>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to Gibiverse?{" "}
        <Link
          href={`/sign-up${callbackUrl !== "/" ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Sign Up
        </Link>
      </p>
    </div>
  )
}

export default function SignInPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="size-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <SignInForm />
    </React.Suspense>
  )
}
