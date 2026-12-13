import { render, screen } from "@testing-library/react"
import { expect, test } from "vitest"
import { CourseMaterialCatalogClient } from "../../app/course-materials/course-material-catalog-client.js"

test("CourseMaterialCatalogClient renders each item's own universityName across multiple universities", () => {
  render(
    <CourseMaterialCatalogClient
      universities={[
        { id: "u-aau", name: "Addis Ababa University" },
        { id: "u-astu", name: "Adama Science and Technology University" },
      ]}
      courses={[
        {
          id: "c-1",
          code: "CS201",
          name: "Data Structures",
          universityId: "u-aau",
          departmentId: "d-cs",
        },
        {
          id: "c-2",
          code: "SE301",
          name: "Software Architecture",
          universityId: "u-astu",
          departmentId: "d-se",
        },
      ]}
      initialCourseMaterials={[
        {
          id: "cm-aau",
          title: "AAU Midterm Exam",
          courseMaterialType: "exam",
          academicPeriod: "2024/2025 semester 1",
          createdAt: "2026-11-10T12:00:00.000Z",
          courseId: "c-1",
          courseCode: "CS201",
          courseName: "Data Structures",
          universityId: "u-aau",
          universityName: "Addis Ababa University",
          departmentId: "d-cs",
        },
        {
          id: "cm-astu",
          title: "ASTU Architecture Notes",
          courseMaterialType: "notes",
          academicPeriod: "2024/2025 semester 2",
          createdAt: "2026-11-11T12:00:00.000Z",
          courseId: "c-2",
          courseCode: "SE301",
          courseName: "Software Architecture",
          universityId: "u-astu",
          universityName: "Adama Science and Technology University",
          departmentId: "d-se",
        },
      ]}
    />
  )

  const aauCard = screen.getByTestId("course-material-card-cm-aau")
  const astuCard = screen.getByTestId("course-material-card-cm-astu")

  expect(aauCard).toHaveTextContent(/Addis Ababa University/)
  expect(aauCard).not.toHaveTextContent(
    /Adama Science and Technology University/
  )
  expect(astuCard).toHaveTextContent(/Adama Science and Technology University/)
  expect(astuCard).not.toHaveTextContent(/Addis Ababa University/)
})
