import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import * as React from "react"
import { expect, test } from "vitest"
import {
  CourseFilterDropdown,
  type CourseFilterDropdownProps,
} from "../../components/course-filter-dropdown.js"
import { SAMPLE_COURSES, SAMPLE_UNIVERSITIES } from "../fixtures.js"

function findOptionByText(text: string): HTMLElement | null {
  const items = Array.from(
    document.querySelectorAll<HTMLElement>("[data-slot='select-item']")
  )
  return items.find((item) => item.textContent?.includes(text) ?? false) ?? null
}

test("CourseFilterDropdown opens, selects university and course without premature dismissal, and clears active filters", async () => {
  const user = userEvent.setup({ pointerEventsCheck: 0 })

  function Harness({
    onFilterLog,
  }: {
    onFilterLog?: (filters: {
      universityId: string | null
      courseId: string | null
    }) => void
  }) {
    const [universityId, setUniversityId] = React.useState<string | null>(null)
    const [courseId, setCourseId] = React.useState<string | null>(null)

    const props: CourseFilterDropdownProps = {
      universities: SAMPLE_UNIVERSITIES,
      courses: SAMPLE_COURSES,
      selectedUniversityId: universityId,
      selectedCourseId: courseId,
      onFilterChange: (next) => {
        setUniversityId(next.universityId)
        setCourseId(next.courseId)
        onFilterLog?.(next)
      },
    }

    return <CourseFilterDropdown {...props} />
  }

  const filterEvents: Array<{
    universityId: string | null
    courseId: string | null
  }> = []

  render(<Harness onFilterLog={(filters) => filterEvents.push(filters)} />)

  const triggerButton = screen.getByTestId("filter-by-course-button")
  expect(triggerButton).toHaveTextContent(/Filter by course/)

  // Popover should initially be closed
  expect(
    screen.queryByTestId("course-filter-dropdown-popover")
  ).not.toBeInTheDocument()

  // 1. Open the Course filter popover
  await user.click(triggerButton)
  expect(
    screen.getByTestId("course-filter-dropdown-popover")
  ).toBeInTheDocument()

  // Course select should be disabled until a university is chosen
  expect(screen.getByTestId("filter-course-trigger")).toBeDisabled()

  // 2. Open University select and select Addis Ababa University
  await user.click(screen.getByTestId("filter-university-trigger"))

  const aauOption = findOptionByText("Addis Ababa University")
  expect(aauOption).not.toBeNull()
  await user.click(aauOption!)

  expect(filterEvents.at(-1)).toEqual({
    universityId: "uni_aau",
    courseId: null,
  })

  // Popover must remain open after selecting a university!
  expect(
    screen.getByTestId("course-filter-dropdown-popover")
  ).toBeInTheDocument()
  expect(triggerButton).toHaveTextContent(/Addis Ababa University/)

  // 3. Course select should now be enabled and scoped to AAU courses
  const courseTriggerAfter = screen.getByTestId("filter-course-trigger")
  expect(courseTriggerAfter).toBeEnabled()

  await user.click(courseTriggerAfter)

  // ASTU course (SE301) must not appear; AAU course (CS101) must appear
  expect(findOptionByText("SE301")).toBeNull()
  const cs101Option = findOptionByText("CS101")
  expect(cs101Option).not.toBeNull()
  await user.click(cs101Option!)

  expect(filterEvents.at(-1)).toEqual({
    universityId: "uni_aau",
    courseId: "course_cs101",
  })

  // Popover must remain open after selecting a course (no premature dismissal)
  expect(
    screen.getByTestId("course-filter-dropdown-popover")
  ).toBeInTheDocument()
  expect(triggerButton).toHaveTextContent(/Addis Ababa University · CS101/)

  // 4. Clear active filters via the inline clear button
  const clearButton = screen.getByLabelText("Clear course filter")
  await user.click(clearButton)

  expect(filterEvents.at(-1)).toEqual({
    universityId: null,
    courseId: null,
  })
  expect(triggerButton).toHaveTextContent(/Filter by course/)
  expect(screen.queryByLabelText("Clear course filter")).not.toBeInTheDocument()
})
