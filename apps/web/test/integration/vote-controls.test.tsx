import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { VoteControls } from "../../components/vote-controls.js"
import { createDeferred, server, setupMswServer } from "./msw-server.js"

const sessionState = vi.hoisted(() => ({
  authenticated: true,
}))

vi.mock("@/lib/auth-client", () => ({
  useSession: () =>
    sessionState.authenticated
      ? {
          data: {
            user: {
              id: "student-1",
              name: "Abebe Bikila",
              email: "abebe@aau.edu.et",
            },
          },
          isPending: false,
        }
      : { data: null, isPending: false },
}))

setupMswServer()

beforeEach(() => {
  sessionState.authenticated = true
})

describe("VoteControls (MSW POST /api/votes)", () => {
  test("supports upvote, toggle off, and switch to downvote with server reconciliation", async () => {
    const user = userEvent.setup()
    const receivedValues: number[] = []
    let serverScore = 10
    let serverVote: 1 | -1 | null = null

    server.use(
      http.post("*/api/votes", async ({ request }) => {
        const body = (await request.json()) as {
          targetType: string
          targetId: string
          value: 1 | -1
        }
        expect(body.targetType).toBe("question")
        expect(body.targetId).toBe("q-1")
        receivedValues.push(body.value)

        if (serverVote === body.value) {
          serverScore -= body.value
          serverVote = null
        } else if (serverVote === null) {
          serverScore += body.value
          serverVote = body.value
        } else {
          serverScore += body.value * 2
          serverVote = body.value
        }

        return HttpResponse.json({
          score: serverScore,
          studentVote: serverVote,
        })
      })
    )

    const onVoteChange = vi.fn()
    render(
      <VoteControls
        targetType="question"
        targetId="q-1"
        initialScore={10}
        initialStudentVote={null}
        onVoteChange={onVoteChange}
      />
    )

    const upvote = screen.getByTestId("upvote-button-q-1")
    const downvote = screen.getByTestId("downvote-button-q-1")
    const score = screen.getByTestId("vote-score-q-1")

    // Upvote
    await user.click(upvote)
    await waitFor(() => expect(upvote).toHaveAttribute("aria-pressed", "true"))
    expect(score).toHaveTextContent("11")

    // Toggle off upvote
    await user.click(upvote)
    await waitFor(() => expect(upvote).toHaveAttribute("aria-pressed", "false"))
    expect(score).toHaveTextContent("10")

    // Downvote
    await user.click(downvote)
    await waitFor(() =>
      expect(downvote).toHaveAttribute("aria-pressed", "true")
    )
    expect(score).toHaveTextContent("9")

    expect(receivedValues).toEqual([1, 1, -1])
    expect(onVoteChange).toHaveBeenCalled()
  })

  test("disables Vote buttons while request is in flight and deduplicates rapid clicks", async () => {
    const user = userEvent.setup()
    const deferred = createDeferred()
    let requestCount = 0

    server.use(
      http.post("*/api/votes", async () => {
        requestCount += 1
        await deferred.promise
        return HttpResponse.json({ score: 6, studentVote: 1 })
      })
    )

    render(
      <VoteControls
        targetType="answer"
        targetId="a-1"
        initialScore={5}
        initialStudentVote={null}
      />
    )

    const upvote = screen.getByTestId("upvote-button-a-1")
    const downvote = screen.getByTestId("downvote-button-a-1")

    await user.click(upvote)
    expect(upvote).toBeDisabled()
    expect(downvote).toBeDisabled()
    expect(screen.getByTestId("vote-score-a-1")).toHaveTextContent("6")

    // Attempt rapid second click while disabled/submitting
    await user.click(upvote)
    await user.click(downvote)
    expect(requestCount).toBe(1)

    deferred.resolve()
    await waitFor(() => expect(upvote).not.toBeDisabled())
    expect(requestCount).toBe(1)
  })

  test("rolls back optimistic Vote and shows error alert on HTTP 500 and network error, clearing on retry success", async () => {
    const user = userEvent.setup()
    const onVoteChange = vi.fn()

    server.use(
      http.post("*/api/votes", () =>
        HttpResponse.json({ error: "Database error" }, { status: 500 })
      )
    )

    render(
      <VoteControls
        targetType="question"
        targetId="q-err"
        initialScore={4}
        initialStudentVote={null}
        onVoteChange={onVoteChange}
      />
    )

    const upvote = screen.getByTestId("upvote-button-q-err")
    const score = screen.getByTestId("vote-score-q-err")

    await user.click(upvote)

    await waitFor(() => {
      expect(upvote).not.toBeDisabled()
      expect(score).toHaveTextContent("4")
      expect(upvote).toHaveAttribute("aria-pressed", "false")
    })
    expect(screen.getByRole("alert")).toHaveTextContent("Database error")
    expect(onVoteChange).toHaveBeenLastCalledWith(4, null)

    // Network drop
    server.use(http.post("*/api/votes", () => HttpResponse.error()))
    await user.click(upvote)

    await waitFor(() => {
      expect(upvote).not.toBeDisabled()
      expect(score).toHaveTextContent("4")
      expect(upvote).toHaveAttribute("aria-pressed", "false")
    })
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Failed to save vote. Please try again."
    )

    // Retry succeeds -> clears previous alert
    const deferred = createDeferred()
    server.use(
      http.post("*/api/votes", async () => {
        await deferred.promise
        return HttpResponse.json({ score: 5, studentVote: 1 })
      })
    )
    await user.click(upvote)
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()

    deferred.resolve()
    await waitFor(() => {
      expect(upvote).not.toBeDisabled()
      expect(score).toHaveTextContent("5")
      expect(upvote).toHaveAttribute("aria-pressed", "true")
    })
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  test("does not POST /api/votes when Student is unauthenticated", async () => {
    sessionState.authenticated = false
    const user = userEvent.setup()
    let requestCount = 0

    server.use(
      http.post("*/api/votes", () => {
        requestCount += 1
        return HttpResponse.json({ score: 1, studentVote: 1 })
      })
    )

    render(
      <VoteControls
        targetType="question"
        targetId="q-unauth"
        initialScore={0}
        initialStudentVote={null}
      />
    )

    await user.click(screen.getByTestId("upvote-button-q-unauth"))
    expect(requestCount).toBe(0)
  })
})
