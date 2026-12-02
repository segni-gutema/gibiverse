import test from "node:test"
import assert from "node:assert/strict"
import * as React from "react"
import { setupDom } from "./dom.js"
import { CourseMaterialCard } from "../components/course-material-card.js"
import { QuestionCard } from "../components/question-card.js"
import { CourseCard } from "../components/course-card.js"
import { CourseFilterToolbar } from "../components/course-filter-toolbar.js"

function withDom(fn: (dom: ReturnType<typeof setupDom>) => Promise<void>) {
  return async () => {
    const dom = setupDom()
    const prevSelf = (globalThis as { self?: unknown }).self
    const prevFetch = globalThis.fetch
    ;(globalThis as { self?: unknown }).self = dom.window
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({}), { status: 200 })) as typeof fetch
    try {
      await fn(dom)
    } finally {
      await dom.render(React.createElement("div"))
      await new Promise((resolve) => setTimeout(resolve, 100))
      await dom.cleanup()
      ;(globalThis as { self?: unknown }).self = prevSelf
      globalThis.fetch = prevFetch
    }
  }
}

test(
  "CourseMaterialCard renders title, university, course code, type pill, and link",
  withDom(async (dom) => {
    await dom.render(
      React.createElement(CourseMaterialCard, {
        material: {
          id: "cm-1",
          title: "Operating Systems Midterm",
          courseMaterialType: "exam",
          universityName: "Addis Ababa University",
          course: { id: "c-1", code: "CS301", name: "Operating Systems" },
          createdAt: new Date().toISOString(),
        },
        testId: "course-material-card-cm-1",
      })
    )

    const card = dom.container.querySelector(
      '[data-testid="course-material-card-cm-1"]'
    )
    assert.ok(card, "Expected course material card")
    assert.strictEqual(card.getAttribute("href"), "/course-materials/cm-1")
    assert.match(card.textContent ?? "", /Operating Systems Midterm/)
    assert.match(card.textContent ?? "", /Addis Ababa University/)
    assert.match(card.textContent ?? "", /CS301/)
  })
)

test(
  "QuestionCard renders title, body, author, course code, answer count, and link",
  withDom(async (dom) => {
    await dom.render(
      React.createElement(QuestionCard, {
        question: {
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
        },
        testId: "question-card-q-1",
      })
    )

    const card = dom.container.querySelector(
      '[data-testid="question-card-q-1"]'
    )
    assert.ok(card, "Expected question card")
    assert.match(
      card.textContent ?? "",
      /How does virtual memory paging work\?/
    )
    assert.match(card.textContent ?? "", /Abebe/)
    assert.match(card.textContent ?? "", /CS301/)
    assert.match(card.textContent ?? "", /3/)
    const link = card.querySelector('a[href="/questions/q-1"]')
    assert.ok(link, "Expected link to /questions/q-1")
  })
)

test(
  "CourseCard renders code, name, university, department, and counters",
  withDom(async (dom) => {
    await dom.render(
      React.createElement(CourseCard, {
        course: {
          id: "c-1",
          code: "CS301",
          name: "Operating Systems",
          universityId: "u-1",
          universityName: "Addis Ababa University",
          departmentId: "d-1",
          departmentName: "Computer Science",
          materialsCount: 12,
          questionsCount: 4,
        },
        testId: "course-card-CS301",
      })
    )

    const card = dom.container.querySelector(
      '[data-testid="course-card-CS301"]'
    )
    assert.ok(card, "Expected course card")
    assert.strictEqual(card.getAttribute("href"), "/courses/c-1")
    assert.match(card.textContent ?? "", /CS301/)
    assert.match(card.textContent ?? "", /Operating Systems/)
    assert.match(card.textContent ?? "", /Addis Ababa University/)
    assert.match(card.textContent ?? "", /Computer Science/)
    assert.match(card.textContent ?? "", /12/)
    assert.match(card.textContent ?? "", /4/)
  })
)

test(
  "CourseFilterToolbar renders university, department, sort selects and reset button",
  withDom(async (dom) => {
    let resetCalled = false
    await dom.render(
      React.createElement(CourseFilterToolbar, {
        universities: [{ id: "u-1", name: "Addis Ababa University" }],
        availableDepartments: [
          { id: "d-1", name: "Computer Science", universityId: "u-1" },
        ],
        selectedUniversityId: "u-1",
        selectedDepartmentId: "all",
        sortBy: "code-asc",
        onUniversityChange: () => {},
        onDepartmentChange: () => {},
        onSortChange: () => {},
        hasActiveFilters: true,
        onResetFilters: () => {
          resetCalled = true
        },
        universityTestId: "course-university-select",
        departmentTestId: "course-department-select",
        sortTestId: "course-sort-select",
        resetTestId: "course-reset-filters",
      })
    )

    assert.ok(
      dom.container.querySelector('[data-testid="course-university-select"]')
    )
    assert.ok(
      dom.container.querySelector('[data-testid="course-department-select"]')
    )
    assert.ok(dom.container.querySelector('[data-testid="course-sort-select"]'))
    const resetBtn = dom.container.querySelector(
      '[data-testid="course-reset-filters"]'
    ) as HTMLButtonElement | null
    assert.ok(resetBtn, "Expected reset button")
    resetBtn.click()
    assert.strictEqual(resetCalled, true)
  })
)
