import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, onTestFinished, test, vi } from "vitest"
import { CourseMaterialCard } from "../../components/course-material-card.js"
import { QuestionCard } from "../../components/question-card.js"
import { CourseCard } from "../../components/course-card.js"
import { CourseFilterToolbar } from "../../components/course-filter-toolbar.js"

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
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({}), { status: 200 })
  )
  onTestFinished(() => {
    vi.restoreAllMocks()
  })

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
        voteScore: 5,
        userVote: null,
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

test("CourseFilterToolbar renders university, department, sort selects and reset button", async () => {
  const user = userEvent.setup()
  const onResetFilters = vi.fn()

  render(
    <CourseFilterToolbar
      universities={[{ id: "u-1", name: "Addis Ababa University" }]}
      availableDepartments={[
        { id: "d-1", name: "Computer Science", universityId: "u-1" },
      ]}
      selectedUniversityId="u-1"
      selectedDepartmentId="all"
      sortBy="code-asc"
      onUniversityChange={() => {}}
      onDepartmentChange={() => {}}
      onSortChange={() => {}}
      hasActiveFilters={true}
      onResetFilters={onResetFilters}
      universityTestId="course-university-select"
      departmentTestId="course-department-select"
      sortTestId="course-sort-select"
      resetTestId="course-reset-filters"
    />
  )

  expect(screen.getByTestId("course-university-select")).toBeInTheDocument()
  expect(screen.getByTestId("course-department-select")).toBeInTheDocument()
  expect(screen.getByTestId("course-sort-select")).toBeInTheDocument()

  const resetBtn = screen.getByTestId("course-reset-filters")
  await user.click(resetBtn)
  expect(onResetFilters).toHaveBeenCalledTimes(1)
})
