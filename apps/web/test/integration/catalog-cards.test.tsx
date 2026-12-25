import { render, screen } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { expect, test } from "vitest"
import { CourseMaterialCard } from "../../components/course-material-card.js"
import { QuestionCard } from "../../components/question-card.js"
import { CourseCard } from "../../components/course-card.js"
import { setupMswServer } from "./msw-server.js"

setupMswServer(
  http.get("*/api/auth/get-session", () => HttpResponse.json(null))
)

test("CourseMaterialCard renders title, university, course code, type pill, and link", () => {
  render(
    <CourseMaterialCard
      material={{
        id: "cm-1",
        title: "Operating Systems Midterm",
        courseMaterialType: "exam",
        universityName: "Addis Ababa University",
        course: { id: "c-1", code: "CS301", name: "Operating Systems" },
        createdAt: new Date().toISOString(),
      }}
      testId="course-material-card-cm-1"
    />
  )

  const card = screen.getByTestId("course-material-card-cm-1")
  expect(card).toHaveAttribute("href", "/course-materials/cm-1")
  expect(card).toHaveTextContent(/Operating Systems Midterm/)
  expect(card).toHaveTextContent(/Addis Ababa University/)
  expect(card).toHaveTextContent(/CS301/)
})

test("QuestionCard renders title, body, author, course code, answer count, and link", () => {
  render(
    <QuestionCard
      question={{
        id: "q-1",
        title: "How does virtual memory paging work?",
        body: "I am confused about page tables and TLB misses.",
        authorName: "Abebe",
        universityName: "Addis Ababa University",
        course: { id: "c-1", code: "CS301", name: "Operating Systems" },
        answerCount: 3,
        createdAt: new Date().toISOString(),
      }}
      testId="question-card-q-1"
    />
  )

  const card = screen.getByTestId("question-card-q-1")
  expect(card).toHaveTextContent(/How does virtual memory paging work\?/)
  expect(card).toHaveTextContent(/Abebe/)
  expect(card).toHaveTextContent(/CS301/)
  expect(card).toHaveTextContent(/3/)
  const link = card.querySelector('a[href="/questions/q-1"]')
  expect(link).not.toBeNull()
})

test("CourseCard renders code, name, university, department, and counters", () => {
  render(
    <CourseCard
      course={{
        id: "c-1",
        code: "CS301",
        name: "Operating Systems",
        universityId: "u-1",
        universityName: "Addis Ababa University",
        departmentId: "d-1",
        departmentName: "Computer Science",
        materialsCount: 12,
        questionsCount: 4,
      }}
      testId="course-card-CS301"
    />
  )

  const card = screen.getByTestId("course-card-CS301")
  expect(card).toHaveAttribute("href", "/courses/c-1")
  expect(card).toHaveTextContent(/CS301/)
  expect(card).toHaveTextContent(/Operating Systems/)
  expect(card).toHaveTextContent(/Addis Ababa University/)
  expect(card).toHaveTextContent(/Computer Science/)
  expect(card).toHaveTextContent(/12/)
  expect(card).toHaveTextContent(/4/)
})

test("QuestionCard strips Markdown and math syntax into plain text previews", () => {
  render(
    <QuestionCard
      question={{
        id: "q-3",
        title: "Simplify **this** expression",
        body: "Given **bold** text, `code`, and $\\frac{1}{2}$ plus $x^2$.",
        studentName: "Kalkidan Tesfaye",
        universityName: "Addis Ababa University",
        course: { id: "c-1", code: "CS201", name: "Data Structures" },
        answerCount: 0,
        createdAt: new Date().toISOString(),
      }}
      testId="question-card-q-3"
    />
  )

  const card = screen.getByTestId("question-card-q-3")
  expect(card).toHaveTextContent(/Given bold text, code, and/)
  expect(card).toHaveTextContent(/x\^2/)
  expect(card.textContent).not.toContain("**")
  expect(card.textContent).not.toContain("\\frac")
  expect(card.textContent).not.toContain("$")
})

test("QuestionCard falls back to studentName when authorName is absent", () => {
  render(
    <QuestionCard
      question={{
        id: "q-2",
        title: "What is a closure?",
        studentName: "Kalkidan Tesfaye",
        universityName: "Addis Ababa University",
        course: { id: "c-1", code: "CS201", name: "Data Structures" },
        answerCount: 0,
        createdAt: new Date().toISOString(),
      }}
      testId="question-card-q-2"
    />
  )

  expect(screen.getByTestId("question-card-q-2")).toHaveTextContent(
    /Kalkidan Tesfaye/
  )
})

test("QuestionCard shows a lightweight Attachment count pill only when attachments exist", () => {
  const { rerender } = render(
    <QuestionCard
      question={{
        id: "q-attach-0",
        title: "Question without images",
        course: { id: "c-1", code: "CS301", name: "Operating Systems" },
        answerCount: 0,
        attachmentCount: 0,
        createdAt: new Date().toISOString(),
      }}
      testId="question-card-q-attach-0"
    />
  )

  expect(
    screen.queryByTestId("question-card-attachment-count-q-attach-0")
  ).not.toBeInTheDocument()

  rerender(
    <QuestionCard
      question={{
        id: "q-attach-2",
        title: "Question with images",
        course: { id: "c-1", code: "CS301", name: "Operating Systems" },
        answerCount: 1,
        attachmentCount: 3,
        createdAt: new Date().toISOString(),
      }}
      testId="question-card-q-attach-2"
    />
  )

  const card = screen.getByTestId("question-card-q-attach-2")
  const pill = screen.getByTestId("question-card-attachment-count-q-attach-2")
  expect(pill).toHaveTextContent("3")
  expect(pill.querySelector("svg")).not.toBeNull()
  expect(card.querySelectorAll("img")).toHaveLength(0)
})
