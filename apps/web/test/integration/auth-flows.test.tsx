import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { GoogleAuthButton } from "../../components/google-auth-button.js"
import ForgotPasswordPage from "../../app/forgot-password/page.js"
import ResetPasswordPage from "../../app/reset-password/page.js"
import SignInPage from "../../app/sign-in/page.js"
import SignUpPage from "../../app/sign-up/page.js"
import { createDeferred, server, setupMswServer } from "./msw-server.js"

const routerMock = {
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  back: vi.fn(),
  forward: vi.fn(),
  prefetch: vi.fn(),
}

let searchParamsMock = new URLSearchParams("callbackUrl=/courses")

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  useSearchParams: () => searchParamsMock,
}))

// Better Auth's better-fetch can capture globalThis.fetch before MSW patches it
// in beforeAll. Delegate through a live globalThis.fetch wrapper so the real
// Better Auth client routes every request through MSW.
vi.mock("@/lib/auth-client", async () => {
  const { createAuthClient } = await import("better-auth/react")
  const client = createAuthClient({
    baseURL: "http://localhost:3000",
    fetchOptions: {
      customFetchImpl: (input, init) => globalThis.fetch(input, init),
    },
  })
  return {
    authClient: client,
    signIn: client.signIn,
    signUp: client.signUp,
    signOut: client.signOut,
    sendVerificationEmail: client.sendVerificationEmail,
    requestPasswordReset: client.requestPasswordReset,
    resetPassword: client.resetPassword,
    useSession: () => ({ data: null, isPending: false }),
  }
})

setupMswServer(
  http.get("*/api/auth/get-session", () => HttpResponse.json(null))
)

beforeEach(() => {
  searchParamsMock = new URLSearchParams("callbackUrl=/courses")
  routerMock.push.mockReset()
  routerMock.replace.mockReset()
  routerMock.refresh.mockReset()
})

describe("SignInPage (MSW Better Auth)", () => {
  test("signs in a Student with email/password and redirects to callbackUrl", async () => {
    const user = userEvent.setup()
    const captured: { body: Record<string, unknown> | null } = { body: null }

    server.use(
      http.post("*/api/auth/sign-in/email", async ({ request }) => {
        captured.body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({
          user: {
            id: "s-1",
            name: "Abebe Bikila",
            email: "abebe@aau.edu.et",
          },
          token: "tok-123",
        })
      })
    )

    render(<SignInPage />)

    await user.type(
      await screen.findByLabelText(/email address/i),
      "abebe@aau.edu.et"
    )
    await user.type(screen.getByLabelText(/password/i), "password123")
    await user.click(screen.getByRole("button", { name: /^sign in$/i }))

    await waitFor(() => {
      expect(routerMock.push).toHaveBeenCalledWith("/courses")
    })
    expect(routerMock.refresh).toHaveBeenCalled()
    expect(captured.body?.email).toBe("abebe@aau.edu.et")
  })

  test("surfaces invalid credentials (401) and disables submit during slow sign-in", async () => {
    const user = userEvent.setup()
    const deferred = createDeferred()

    server.use(
      http.post("*/api/auth/sign-in/email", async () => {
        await deferred.promise
        return HttpResponse.json(
          {
            code: "INVALID_EMAIL_OR_PASSWORD",
            message: "Invalid email or password",
          },
          { status: 401 }
        )
      })
    )

    render(<SignInPage />)

    await user.type(
      await screen.findByLabelText(/email address/i),
      "abebe@aau.edu.et"
    )
    await user.type(screen.getByLabelText(/password/i), "wrongpass")

    const submit = screen.getByRole("button", { name: /^sign in$/i })
    await user.click(submit)
    expect(submit).toBeDisabled()

    deferred.resolve()
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /invalid email or password/i
    )
    expect(submit).not.toBeDisabled()
  })

  test("surfaces network error when auth API is unreachable", async () => {
    const user = userEvent.setup()
    server.use(
      http.post("*/api/auth/sign-in/email", () => HttpResponse.error())
    )

    render(<SignInPage />)

    await user.type(
      await screen.findByLabelText(/email address/i),
      "abebe@aau.edu.et"
    )
    await user.type(screen.getByLabelText(/password/i), "password123")
    await user.click(screen.getByRole("button", { name: /^sign in$/i }))

    expect(await screen.findByRole("alert")).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: /^sign in$/i })
    ).not.toBeDisabled()
  })

  test("shows verification prompt with resend button on 403 EMAIL_NOT_VERIFIED", async () => {
    const user = userEvent.setup()

    server.use(
      http.post("*/api/auth/sign-in/email", () =>
        HttpResponse.json(
          {
            code: "EMAIL_NOT_VERIFIED",
            message: "Email not verified",
          },
          { status: 403 }
        )
      )
    )

    render(<SignInPage />)

    await user.type(
      await screen.findByLabelText(/email address/i),
      "unverified@aau.edu.et"
    )
    await user.type(screen.getByLabelText(/password/i), "password123")
    await user.click(screen.getByRole("button", { name: /^sign in$/i }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /verify your email address/i
    )
    expect(
      screen.getByRole("button", { name: /resend verification email/i })
    ).toBeDisabled()
  })

  test("links to /forgot-password and shows success notice after reset", async () => {
    searchParamsMock = new URLSearchParams("reset=success")
    render(<SignInPage />)

    expect(
      await screen.findByRole("link", { name: /forgot password\?/i })
    ).toHaveAttribute("href", "/forgot-password")
    expect(screen.getByRole("status")).toHaveTextContent(
      /password has been reset/i
    )
  })
})

describe("ForgotPasswordPage (MSW)", () => {
  test("submits email with redirectTo=/reset-password and displays generic confirmation", async () => {
    const user = userEvent.setup()
    const captured: { body: Record<string, unknown> | null } = { body: null }

    server.use(
      http.post("*/api/auth/request-password-reset", async ({ request }) => {
        captured.body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({
          status: true,
          message:
            "If this email exists in our system, check your email for the reset link",
        })
      })
    )

    render(<ForgotPasswordPage />)

    await user.type(
      screen.getByLabelText(/email address/i),
      "student@aau.edu.et"
    )
    await user.click(screen.getByRole("button", { name: /send reset link/i }))

    expect(
      await screen.findByRole("heading", { name: /check your email/i })
    ).toBeInTheDocument()
    expect(
      screen.getByText(/if that email address is registered/i)
    ).toBeInTheDocument()
    expect(captured.body).toEqual({
      email: "student@aau.edu.et",
      redirectTo: "/reset-password",
    })
  })
})

describe("ResetPasswordPage (MSW)", () => {
  test("validates short password, submits token + newPassword, and redirects to /sign-in?reset=success", async () => {
    searchParamsMock = new URLSearchParams("token=valid-reset-token")
    const user = userEvent.setup()
    const captured: { body: Record<string, unknown> | null } = { body: null }

    server.use(
      http.post("*/api/auth/reset-password", async ({ request }) => {
        captured.body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ status: true })
      })
    )

    render(<ResetPasswordPage />)

    const passwordInput = await screen.findByLabelText(/new password/i)
    await user.type(passwordInput, "short")
    await user.click(screen.getByRole("button", { name: /reset password/i }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /at least 8 characters/i
    )
    expect(captured.body).toBeNull()

    await user.clear(passwordInput)
    await user.type(passwordInput, "NewSecurePass123!")
    await user.click(screen.getByRole("button", { name: /reset password/i }))

    await waitFor(() => {
      expect(routerMock.replace).toHaveBeenCalledWith("/sign-in?reset=success")
    })
    expect(captured.body).toEqual({
      newPassword: "NewSecurePass123!",
      token: "valid-reset-token",
    })
  })

  test("renders invalid/expired state linking to /forgot-password on ?error=INVALID_TOKEN", async () => {
    searchParamsMock = new URLSearchParams("error=INVALID_TOKEN")
    render(<ResetPasswordPage />)

    expect(
      await screen.findByRole("heading", { name: /invalid or expired/i })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: /request a new reset link/i })
    ).toHaveAttribute("href", "/forgot-password")
  })

  test("renders invalid/expired state when token query param is missing", async () => {
    searchParamsMock = new URLSearchParams("")
    render(<ResetPasswordPage />)

    expect(
      await screen.findByRole("heading", { name: /invalid or expired/i })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: /request a new reset link/i })
    ).toHaveAttribute("href", "/forgot-password")
  })
})

describe("SignUpPage (MSW Student registration)", () => {
  test("registers a Student and displays the Check your email confirmation with cooldown", async () => {
    const user = userEvent.setup()
    const captured: { body: Record<string, unknown> | null } = { body: null }

    server.use(
      http.post("*/api/auth/sign-up/email", async ({ request }) => {
        captured.body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({
          user: {
            id: "s-new",
            name: captured.body.name,
            email: captured.body.email,
            emailVerified: false,
          },
          token: null,
        })
      })
    )

    render(<SignUpPage />)

    await user.type(
      await screen.findByLabelText(/full name/i),
      "Chaltu Gemechu"
    )
    await user.type(
      screen.getByLabelText(/email address/i),
      "chaltu@aau.edu.et"
    )
    await user.type(screen.getByLabelText(/password/i), "securepass1")
    await user.click(
      screen.getByRole("button", { name: /register as student/i })
    )

    expect(
      await screen.findByRole("heading", { name: /check your email/i })
    ).toBeInTheDocument()
    expect(screen.getByText("chaltu@aau.edu.et")).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: /resend verification email/i })
    ).toBeDisabled()
    expect(
      screen.getByRole("button", { name: /back to sign in/i })
    ).toHaveAttribute("href", "/sign-in?callbackUrl=%2Fcourses")
    expect(captured.body?.name).toBe("Chaltu Gemechu")
    expect(captured.body?.email).toBe("chaltu@aau.edu.et")
    expect(captured.body?.callbackURL).toBe("/courses")
  })

  test("validates short password client-side and surfaces duplicate Student registration error", async () => {
    const user = userEvent.setup()
    let calls = 0

    server.use(
      http.post("*/api/auth/sign-up/email", () => {
        calls += 1
        return HttpResponse.json(
          {
            code: "USER_ALREADY_EXISTS",
            message: "User already exists. Use another email.",
          },
          { status: 422 }
        )
      })
    )

    render(<SignUpPage />)

    await user.type(await screen.findByLabelText(/full name/i), "Alex Doe")
    await user.type(screen.getByLabelText(/email address/i), "alex@aau.edu.et")
    await user.type(screen.getByLabelText(/password/i), "short")
    await user.click(
      screen.getByRole("button", { name: /register as student/i })
    )

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /at least 8 characters/i
    )
    expect(calls).toBe(0)

    await user.clear(screen.getByLabelText(/password/i))
    await user.type(screen.getByLabelText(/password/i), "validpass123")
    await user.click(
      screen.getByRole("button", { name: /register as student/i })
    )

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /already exists/i
    )
    expect(calls).toBe(1)
  })
})

describe("GoogleAuthButton (MSW social OAuth initiation & failure)", () => {
  test("initiates Google OAuth POST and disables button while pending", async () => {
    const user = userEvent.setup()
    const deferred = createDeferred()
    const captured: { body: Record<string, unknown> | null } = { body: null }

    server.use(
      http.post("*/api/auth/sign-in/social", async ({ request }) => {
        captured.body = (await request.json()) as Record<string, unknown>
        await deferred.promise
        return HttpResponse.json({
          url: "https://accounts.google.com/o/oauth2/v2/auth?mock=1",
          redirect: false,
        })
      })
    )

    const onError = vi.fn()
    render(<GoogleAuthButton callbackUrl="/questions" onError={onError} />)

    const button = screen.getByTestId("google-auth-button")
    await user.click(button)

    await waitFor(() => {
      expect(captured.body).not.toBeNull()
    })
    expect(captured.body?.provider).toBe("google")
    expect(captured.body?.callbackURL).toBe("/questions")
    expect(button).toBeDisabled()

    deferred.resolve()
    await waitFor(() => {
      expect(button).not.toBeDisabled()
    })
    expect(onError).not.toHaveBeenCalled()
  })

  test("calls onError and re-enables button when OAuth API resolves with HTTP 500 JSON", async () => {
    const user = userEvent.setup()
    const onError = vi.fn()

    server.use(
      http.post("*/api/auth/sign-in/social", () =>
        HttpResponse.json(
          { message: "Google OAuth unavailable" },
          { status: 500 }
        )
      )
    )

    render(<GoogleAuthButton callbackUrl="/questions" onError={onError} />)

    const button = screen.getByTestId("google-auth-button")
    await user.click(button)

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith("Google OAuth unavailable")
    })
    expect(button).not.toBeDisabled()
  })
})
