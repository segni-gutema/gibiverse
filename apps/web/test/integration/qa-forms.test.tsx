import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { AnswerComposer } from "../../components/answer-composer.js"
import { AskQuestionDialog } from "../../components/ask-question-dialog.js"
import { QuestionDiscussion } from "../../components/question-discussion.js"
import type { QuestionDetail } from "../../app/questions/presentation.js"
import { SAMPLE_UNIVERSITIES } from "../fixtures.js"
import { createDeferred, server, setupMswServer } from "./msw-server.js"

const routerMock = {
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  back: vi.fn(),
  forward: vi.fn(),
  prefetch: vi.fn(),
}

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
}))

const sessionState = vi.hoisted(() => ({
  userId: "student-author-1",
}))

vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({
    data: {
      user: {
        id: sessionState.userId,
        name: "Abebe Bikila",
        email: "abebe@aau.edu.et",
      },
    },
    isPending: false,
  }),
}))

setupMswServer()

beforeEach(() => {
  routerMock.push.mockReset()
  routerMock.replace.mockReset()
  routerMock.refresh.mockReset()
  sessionState.userId = "student-author-1"
  server.use(
    http.get("*/api/courses/:id", ({ params }) =>
      HttpResponse.json({
        id: params.id,
        code: "CS101",
        name: "Introduction to Computer Science",
        universityId: "uni_aau",
        universityName: "Addis Ababa University",
        departmentId: "dept_cs",
        departmentName: "Computer Science",
        materialsCount: 0,
        questionsCount: 0,
      })
    )
  )
})

describe("AskQuestionDialog (MSW POST /api/questions)", () => {
  test("submits a valid Question and navigates to /questions", async () => {
    const user = userEvent.setup({ delay: null })
    const onOpenChange = vi.fn()
    let capturedBody: Record<string, string> | null = null

    server.use(
      http.post("*/api/questions", async ({ request }) => {
        capturedBody = (await request.json()) as Record<string, string>
        return HttpResponse.json(
          { id: "q-new-1", ...capturedBody },
          { status: 201 }
        )
      })
    )

    render(
      <AskQuestionDialog
        open
        onOpenChange={onOpenChange}
        universities={SAMPLE_UNIVERSITIES}
        initialCourseId="course_cs101"
      />
    )

    await user.type(
      screen.getByLabelText(/title/i),
      "How does merge sort handle O(n log n)?"
    )
    await user.type(
      screen.getByLabelText(/^question$/i),
      "Can someone explain the recurrence relation T(n) = 2T(n/2) + O(n)?"
    )
    await user.click(screen.getByRole("button", { name: /post question/i }))

    await waitFor(() => {
      expect(routerMock.push).toHaveBeenCalledWith("/questions")
    })
    expect(routerMock.refresh).toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(capturedBody).toEqual({
      courseId: "course_cs101",
      title: "How does merge sort handle O(n log n)?",
      body: "Can someone explain the recurrence relation T(n) = 2T(n/2) + O(n)?",
    })
  })

  test("validates whitespace-only inputs without calling API and respects max title length", async () => {
    const user = userEvent.setup({ delay: null })
    let apiCalls = 0

    server.use(
      http.post("*/api/questions", () => {
        apiCalls += 1
        return HttpResponse.json({ id: "q-bad" }, { status: 201 })
      })
    )

    render(
      <AskQuestionDialog
        open
        onOpenChange={vi.fn()}
        universities={SAMPLE_UNIVERSITIES}
        initialCourseId="course_cs101"
      />
    )

    const titleInput = screen.getByLabelText(/title/i)
    const bodyInput = screen.getByLabelText(/^question$/i)

    expect(titleInput).toHaveAttribute("maxLength", "200")

    await user.type(titleInput, "   ")
    await user.type(bodyInput, "Valid body")
    await user.click(screen.getByRole("button", { name: /post question/i }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /title is required/i
    )
    expect(apiCalls).toBe(0)
  })

  test("disables submit and cancel while posting and deduplicates rapid clicks", async () => {
    const user = userEvent.setup({ delay: null })
    const deferred = createDeferred()
    let apiCalls = 0

    server.use(
      http.post("*/api/questions", async () => {
        apiCalls += 1
        await deferred.promise
        return HttpResponse.json({ id: "q-slow" }, { status: 201 })
      })
    )

    render(
      <AskQuestionDialog
        open
        onOpenChange={vi.fn()}
        universities={SAMPLE_UNIVERSITIES}
        initialCourseId="course_cs101"
      />
    )

    await user.type(screen.getByLabelText(/title/i), "Slow question")
    await user.type(screen.getByLabelText(/^question$/i), "Testing slow state")

    const submit = screen.getByRole("button", { name: /post question/i })
    await user.click(submit)

    expect(
      await screen.findByRole("button", { name: /posting/i })
    ).toBeDisabled()
    expect(screen.getByRole("button", { name: /cancel/i })).toBeDisabled()

    await user.click(screen.getByRole("button", { name: /posting/i }))
    expect(apiCalls).toBe(1)

    deferred.resolve()
    await waitFor(() =>
      expect(routerMock.push).toHaveBeenCalledWith("/questions")
    )
  })

  test("surfaces API 500 and network errors in role=alert and re-enables submit", async () => {
    const user = userEvent.setup({ delay: null })

    server.use(
      http.post("*/api/questions", () =>
        HttpResponse.json({ error: "Database offline" }, { status: 500 })
      )
    )

    render(
      <AskQuestionDialog
        open
        onOpenChange={vi.fn()}
        universities={SAMPLE_UNIVERSITIES}
        initialCourseId="course_cs101"
      />
    )

    await user.type(screen.getByLabelText(/title/i), "Failure test")
    await user.type(screen.getByLabelText(/^question$/i), "Body content")
    await user.click(screen.getByRole("button", { name: /post question/i }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Database offline"
    )
    expect(
      screen.getByRole("button", { name: /post question/i })
    ).not.toBeDisabled()

    server.use(http.post("*/api/questions", () => HttpResponse.error()))
    await user.click(screen.getByRole("button", { name: /post question/i }))

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument()
    })
    expect(
      screen.getByRole("button", { name: /post question/i })
    ).not.toBeDisabled()
  })
})

describe("AnswerComposer (MSW POST /api/questions/:id/answers)", () => {
  test("renders sign-in prompt when Student is unauthenticated", () => {
    render(
      <AnswerComposer
        questionId="q-1"
        isAuthenticated={false}
        onAnswerSubmitted={vi.fn()}
      />
    )

    expect(
      screen.getByTestId("answer-unauthenticated-prompt")
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: /sign in to answer/i })
    ).toHaveAttribute("href", expect.stringContaining("/sign-in?callbackUrl="))
  })

  test("posts an Answer, toggles preview tab, clears input, and handles slow/error states", async () => {
    const user = userEvent.setup({ delay: null })
    const onAnswerSubmitted = vi.fn()
    const deferred = createDeferred()
    let calls = 0

    server.use(
      http.post("*/api/questions/q-1/answers", async ({ request }) => {
        calls += 1
        const body = (await request.json()) as { body: string }
        await deferred.promise
        return HttpResponse.json(
          {
            id: "ans-new-1",
            questionId: "q-1",
            studentId: "student-author-1",
            studentName: "Abebe Bikila",
            body: body.body,
            isAccepted: false,
            createdAt: "2026-12-01T10:00:00.000Z",
          },
          { status: 201 }
        )
      })
    )

    render(
      <AnswerComposer
        questionId="q-1"
        isAuthenticated
        onAnswerSubmitted={onAnswerSubmitted}
      />
    )

    const submit = screen.getByTestId("submit-answer-button")
    expect(submit).toBeDisabled()

    await user.type(
      screen.getByTestId("answer-body-input"),
      "Use the **Master Theorem** with `a=2, b=2`."
    )
    expect(submit).not.toBeDisabled()

    await user.click(screen.getByTestId("tab-preview"))
    expect(screen.getByTestId("answer-preview-pane")).toHaveTextContent(
      /Master Theorem/
    )

    await user.click(submit)
    expect(submit).toBeDisabled()
    expect(submit).toHaveTextContent("Posting...")
    expect(calls).toBe(1)

    deferred.resolve()
    await waitFor(() => {
      expect(onAnswerSubmitted).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "ans-new-1",
        })
      )
    })
    expect(screen.getByTestId("answer-body-input")).toHaveValue("")
  })

  test("surfaces API 500 error when Answer submission fails", async () => {
    const user = userEvent.setup({ delay: null })

    server.use(
      http.post("*/api/questions/q-err/answers", () =>
        HttpResponse.json({ error: "Answer service down" }, { status: 500 })
      )
    )

    render(
      <AnswerComposer
        questionId="q-err"
        isAuthenticated
        onAnswerSubmitted={vi.fn()}
      />
    )

    await user.type(screen.getByTestId("answer-body-input"), "My answer")
    await user.click(screen.getByTestId("submit-answer-button"))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Answer service down"
    )
    expect(screen.getByTestId("submit-answer-button")).not.toBeDisabled()
  })
})

describe("QuestionDiscussion (MSW Accepted Answer toggle)", () => {
  const baseQuestion: QuestionDetail = {
    id: "q-100",
    courseId: "course_cs101",
    courseCode: "CS101",
    courseName: "Introduction to Computer Science",
    studentId: "student-author-1",
    studentName: "Abebe Bikila",
    title: "What is dynamic programming?",
    body: "Please explain memoization vs tabulation.",
    answerCount: 1,
    acceptedAnswerId: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    answers: [
      {
        id: "ans-1",
        questionId: "q-100",
        studentId: "student-peer-2",
        studentName: "Tigist Haile",
        body: "Memoization is top-down; tabulation is bottom-up.",
        isAccepted: false,
        createdAt: "2026-12-01T11:00:00.000Z",
        updatedAt: "2026-12-01T11:00:00.000Z",
      },
    ],
  }

  test("marks and unmarks an Accepted Answer and handles 500 failures", async () => {
    const user = userEvent.setup({ delay: null })
    const payloads: Array<{ answerId: string | null }> = []

    server.use(
      http.post("*/api/questions/q-100/accept", async ({ request }) => {
        const body = (await request.json()) as { answerId: string | null }
        payloads.push(body)
        return HttpResponse.json({ acceptedAnswerId: body.answerId })
      })
    )

    render(<QuestionDiscussion initialQuestion={baseQuestion} />)

    const acceptBtn = screen.getByTestId("accept-button-ans-1")
    await user.click(acceptBtn)

    await waitFor(() => {
      expect(screen.getByTestId("accepted-badge-ans-1")).toHaveTextContent(
        "Accepted Answer"
      )
    })
    expect(payloads[0]).toEqual({ answerId: "ans-1" })

    // Now simulate server 500 when trying to unmark
    server.use(
      http.post("*/api/questions/q-100/accept", () =>
        HttpResponse.json(
          { error: "Cannot update accepted answer" },
          { status: 500 }
        )
      )
    )
    await user.click(acceptBtn)

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Cannot update accepted answer"
    )
    expect(screen.getByTestId("accepted-badge-ans-1")).toBeInTheDocument()
  })
})
