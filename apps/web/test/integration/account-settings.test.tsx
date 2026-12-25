import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { AccountSettingsClient } from "../../app/dashboard/account/account-settings-client.js"
import { DashboardShell } from "../../components/dashboard-shell.js"
import { Header } from "../../components/header.js"
import { server, setupMswServer } from "./msw-server.js"

const routerMock = {
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}
const refetchMock = vi.fn().mockResolvedValue(undefined)

let currentPathname = "/dashboard/account"
let searchParamsMock = new URLSearchParams()

const mockUser = {
  id: "u-1",
  name: "Selamawit Bekele",
  email: "selam@aau.edu.et",
  role: "student",
  image: null,
}

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  usePathname: () => currentPathname,
  useSearchParams: () => searchParamsMock,
}))

vi.mock("@/lib/auth-client", async () => {
  const { createAuthClient } = await import("better-auth/react")
  const authClient = createAuthClient({
    baseURL: "http://localhost:3000",
    fetchOptions: {
      customFetchImpl: (input, init) => globalThis.fetch(input, init),
    },
  })
  return {
    authClient,
    signIn: authClient.signIn,
    signUp: authClient.signUp,
    signOut: authClient.signOut,
    updateUser: authClient.updateUser,
    changePassword: authClient.changePassword,
    linkSocial: authClient.linkSocial,
    unlinkAccount: authClient.unlinkAccount,
    listAccounts: authClient.listAccounts,
    deleteUser: authClient.deleteUser,
    useSession: () => ({
      data: { user: mockUser, session: { id: "s-1" } },
      isPending: false,
      refetch: refetchMock,
    }),
  }
})

setupMswServer(
  http.get("*/api/auth/get-session", () =>
    HttpResponse.json({ user: mockUser, session: { id: "s-1" } })
  )
)

beforeEach(() => {
  currentPathname = "/dashboard/account"
  searchParamsMock = new URLSearchParams()
  routerMock.push.mockReset()
  routerMock.replace.mockReset()
  routerMock.refresh.mockReset()
  refetchMock.mockClear()
})

describe("AccountSettingsClient (MSW)", () => {
  test("renders Identity with editable name and disabled email, and updates display name", async () => {
    const user = userEvent.setup()
    let updatedName: unknown = null

    server.use(
      http.get("*/api/auth/list-accounts", () =>
        HttpResponse.json([
          {
            id: "acc-cred",
            providerId: "credential",
            accountId: "u-1",
            userId: "u-1",
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
            scopes: [],
          },
        ])
      ),
      http.post("*/api/auth/update-user", async ({ request }) => {
        const body = (await request.json()) as { name: string }
        updatedName = body.name
        return HttpResponse.json({ status: true })
      })
    )

    render(<AccountSettingsClient />)

    const emailInput = screen.getByLabelText("Email")
    expect(emailInput).toBeDisabled()
    expect(emailInput).toHaveValue("selam@aau.edu.et")

    const nameInput = screen.getByLabelText("Display Name")
    await user.clear(nameInput)
    await user.type(nameInput, "Selam B.")
    await user.click(screen.getByRole("button", { name: "Save Name" }))

    await waitFor(() => {
      expect(updatedName).toBe("Selam B.")
      expect(screen.getByTestId("identity-notice")).toHaveTextContent(
        "Display name updated."
      )
    })
    expect(refetchMock).toHaveBeenCalled()
  })

  test("passwordless Google-only User sees Set Password, disabled Unlink Google, and email deletion modal; setting password unlocks Unlink", async () => {
    const user = userEvent.setup()
    let hasCredential = false
    let setPasswordBody: unknown = null

    server.use(
      http.get("*/api/auth/list-accounts", () => {
        const list = [
          {
            id: "acc-google",
            providerId: "google",
            accountId: "g-123",
            userId: "u-1",
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
            scopes: [],
          },
        ]
        if (hasCredential) {
          list.push({
            id: "acc-cred",
            providerId: "credential",
            accountId: "u-1",
            userId: "u-1",
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
            scopes: [],
          })
        }
        return HttpResponse.json(list)
      }),
      http.post("*/api/account/set-password", async ({ request }) => {
        setPasswordBody = await request.json()
        hasCredential = true
        return HttpResponse.json({ status: true })
      }),
      http.post("*/api/auth/delete-user", () =>
        HttpResponse.json({
          success: true,
          message: "Verification email sent",
        })
      )
    )

    render(<AccountSettingsClient />)

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Set Password" })
      ).toBeInTheDocument()
      expect(screen.getByTestId("unlink-google-button")).toBeInTheDocument()
    })

    const unlinkButton = screen.getByTestId("unlink-google-button")
    expect(unlinkButton).toBeDisabled()
    expect(screen.getByTestId("unlink-google-lockout-note")).toBeVisible()

    // Open Delete Account dialog for passwordless Google-only User
    await user.click(screen.getByTestId("open-delete-account-button"))
    expect(
      screen.getByTestId("send-delete-verification-button")
    ).toBeInTheDocument()
    await user.click(screen.getByTestId("send-delete-verification-button"))
    await waitFor(() => {
      expect(screen.getByTestId("delete-account-email-sent")).toHaveTextContent(
        "selam@aau.edu.et"
      )
    })
    await user.click(screen.getByText("Close", { selector: "button" }))

    // Set password -> unlocks Unlink Google and switches to Change Password
    await user.type(screen.getByLabelText("New Password"), "StrongPass123!")
    await user.type(screen.getByLabelText("Confirm Password"), "StrongPass123!")
    await user.click(screen.getByRole("button", { name: "Set Password" }))

    await waitFor(() => {
      expect(setPasswordBody).toEqual({ newPassword: "StrongPass123!" })
      expect(
        screen.getByRole("heading", { name: "Change Password" })
      ).toBeInTheDocument()
      expect(screen.getByTestId("unlink-google-button")).not.toBeDisabled()
    })
  })

  test("credential User deletes account with password confirmation and redirects to /", async () => {
    const user = userEvent.setup()
    let deleteBody: unknown = null

    server.use(
      http.get("*/api/auth/list-accounts", () =>
        HttpResponse.json([
          {
            id: "acc-cred",
            providerId: "credential",
            accountId: "u-1",
            userId: "u-1",
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
            scopes: [],
          },
        ])
      ),
      http.post("*/api/auth/delete-user", async ({ request }) => {
        deleteBody = await request.json()
        return HttpResponse.json({ success: true, message: "User deleted" })
      })
    )

    render(<AccountSettingsClient />)

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Change Password" })
      ).toBeInTheDocument()
    })

    await user.click(screen.getByTestId("open-delete-account-button"))
    await user.type(
      screen.getByLabelText("Confirm Current Password"),
      "MyCurrentPass123!"
    )
    await user.click(screen.getByTestId("confirm-delete-account-button"))

    await waitFor(() => {
      expect(deleteBody).toMatchObject({ password: "MyCurrentPass123!" })
      expect(routerMock.push).toHaveBeenCalledWith("/")
    })
  })
})

describe("Header and DashboardShell navigation", () => {
  test("Header avatar dropdown includes Contributions and Account Settings links", async () => {
    const user = userEvent.setup()
    render(<Header />)

    await user.click(screen.getByTestId("student-avatar-trigger"))
    expect(screen.getByTestId("header-contributions-link")).toHaveAttribute(
      "href",
      "/dashboard"
    )
    expect(screen.getByTestId("header-account-settings-link")).toHaveAttribute(
      "href",
      "/dashboard/account"
    )
  })

  test("DashboardShell renders desktop rail destinations and opens mobile drawer", async () => {
    const user = userEvent.setup()
    render(
      <DashboardShell>
        <div>Content</div>
      </DashboardShell>
    )

    const rail = screen.getByTestId("dashboard-desktop-rail")
    expect(rail).toHaveTextContent("Course Materials")
    expect(rail).toHaveTextContent("Questions")
    expect(rail).toHaveTextContent("Answers")
    expect(rail).toHaveTextContent("Account Settings")

    await user.click(screen.getByTestId("dashboard-mobile-menu-trigger"))
    expect(screen.getByTestId("dashboard-drawer-identity")).toHaveTextContent(
      "Selamawit Bekele"
    )
    expect(screen.getByTestId("dashboard-quick-create")).toHaveTextContent(
      "Upload Course Material"
    )
    expect(screen.getByTestId("dashboard-quick-create")).toHaveTextContent(
      "Ask Question"
    )
  })
})
