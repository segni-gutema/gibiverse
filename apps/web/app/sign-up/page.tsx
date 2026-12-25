"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  GraduationCap,
  Loader2,
  AlertCircle,
  MailCheck,
  CheckCircle2,
} from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import { sendVerificationEmail, signUp, useSession } from "@/lib/auth-client"
import { GoogleAuthButton } from "@/components/google-auth-button"

const RESEND_COOLDOWN_SECONDS = 60

function SignUpForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const callbackUrl = searchParams.get("callbackUrl") || "/"

  const { data: session, isPending: isSessionPending } = useSession()

  const [name, setName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [isLoading, setIsLoading] = React.useState(false)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [submittedEmail, setSubmittedEmail] = React.useState<string | null>(
    null
  )
  const [isResending, setIsResending] = React.useState(false)
  const [resendMessage, setResendMessage] = React.useState<string | null>(null)
  const [resendError, setResendError] = React.useState<string | null>(null)
  const [cooldown, setCooldown] = React.useState(0)

  // Redirect to home if already authenticated
  React.useEffect(() => {
    if (!isSessionPending && session?.user) {
      router.replace("/")
    }
  }, [session, isSessionPending, router])

  // Countdown for resend verification button
  React.useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (!name.trim()) {
      setErrorMessage("Please enter your name.")
      return
    }

    if (!email || !password) {
      setErrorMessage("Please enter both email and password.")
      return
    }

    if (password.length < 8) {
      setErrorMessage("Password must be at least 8 characters long.")
      return
    }

    setIsLoading(true)
    try {
      const normalizedEmail = email.trim()
      const result = await signUp.email({
        name: name.trim(),
        email: normalizedEmail,
        password,
        callbackURL: callbackUrl,
      })

      if (result?.error) {
        setErrorMessage(
          result.error.message ||
            "Failed to register student. Please try again."
        )
      } else {
        setSubmittedEmail(normalizedEmail)
        setCooldown(RESEND_COOLDOWN_SECONDS)
        setResendMessage(null)
        setResendError(null)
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
    if (!submittedEmail || cooldown > 0 || isResending) return
    setIsResending(true)
    setResendMessage(null)
    setResendError(null)
    try {
      const result = await sendVerificationEmail({
        email: submittedEmail,
        callbackURL: callbackUrl,
      })
      if (result?.error) {
        setResendError(
          result.error.message || "Failed to resend verification email."
        )
      } else {
        setResendMessage("A new verification email has been sent.")
        setCooldown(RESEND_COOLDOWN_SECONDS)
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to resend verification email."
      setResendError(message)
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

  const signInHref = `/sign-in${callbackUrl !== "/" ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`

  if (submittedEmail) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col justify-center px-4 py-12 sm:px-6">
        <div className="mb-8 flex flex-col items-center space-y-2 text-center">
          <div className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <MailCheck className="size-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Check your email
          </h1>
          <p className="text-sm text-muted-foreground">
            We sent a verification link to{" "}
            <span className="font-medium text-foreground">
              {submittedEmail}
            </span>
            . Click the link to verify your email and sign in.
          </p>
        </div>

        <div className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm">
          {resendMessage && (
            <div
              className="flex items-center gap-2 rounded-lg bg-primary/10 p-3 text-sm text-primary"
              role="status"
            >
              <CheckCircle2 className="size-4 shrink-0" />
              <span>{resendMessage}</span>
            </div>
          )}

          {resendError && (
            <div
              className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
              role="alert"
            >
              <AlertCircle className="size-4 shrink-0" />
              <span>{resendError}</span>
            </div>
          )}

          <p className="text-sm text-muted-foreground">
            The verification link expires in 24 hours. Didn&apos;t receive it?
            Check your spam folder or resend the email below.
          </p>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={cooldown > 0 || isResending}
            onClick={handleResendVerification}
          >
            {isResending ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : null}
            {cooldown > 0
              ? `Resend verification email (${cooldown}s)`
              : "Resend verification email"}
          </Button>

          <Button
            render={<Link href={signInHref} />}
            nativeButton={false}
            className="w-full"
          >
            Back to Sign In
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
          Student Registration
        </h1>
        <p className="text-sm text-muted-foreground">
          Join Gibiverse to share course materials and participate in academic
          Q&amp;A
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
        {errorMessage && (
          <div
            className="mb-4 flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
            role="alert"
          >
            <AlertCircle className="size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Google OAuth One-Click */}
        <GoogleAuthButton
          callbackUrl={callbackUrl}
          text="Sign up with Google"
          disabled={isLoading}
          onError={setErrorMessage}
          testId="google-signup-button"
        />

        <div className="relative mb-5">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-border" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-card px-2 text-muted-foreground">
              Or register with email
            </span>
          </div>
        </div>

        {/* Email & Password Form */}
        <form onSubmit={handleEmailSignUp} className="space-y-4">
          <div>
            <label
              htmlFor="name"
              className="mb-1 block text-sm font-medium text-foreground"
            >
              Full name
            </label>
            <input
              id="name"
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alex Doe"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring focus:outline-none"
            />
          </div>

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
            <label
              htmlFor="password"
              className="mb-1 block text-sm font-medium text-foreground"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
            Register as Student
          </Button>
        </form>
      </div>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already registered?{" "}
        <Link
          href={signInHref}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Sign In
        </Link>
      </p>
    </div>
  )
}

export default function SignUpPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="size-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <SignUpForm />
    </React.Suspense>
  )
}
