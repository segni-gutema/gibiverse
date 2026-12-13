import { expect, test } from "vitest"
import {
  filterCourses,
  filterCourseMaterialsByType,
  getCourseDetailsEmptyState,
  getAvailableDepartments,
  isDepartmentCompatibleWithUniversity,
  formatMaterialsCount,
  formatQuestionsCount,
  type CourseSummary,
  type ScopedMaterialItem,
  type Department,
} from "../../app/courses/presentation.js"
import { SAMPLE_COURSE_CARDS as SAMPLE_COURSES } from "../fixtures.js"

const SAMPLE_DEPARTMENTS: Department[] = [
  { id: "d-cs", name: "Computer Science", universityId: "u-aau" },
  { id: "d-math", name: "Mathematics", universityId: "u-aau" },
  { id: "d-phys", name: "Physics", universityId: "u-aau" },
  { id: "d-se", name: "Software Engineering", universityId: "u-astu" },
]

test("filterCourses filters by universityId", () => {
  const result = filterCourses(SAMPLE_COURSES, {
    universityId: "u-astu",
  })
  expect(result).toHaveLength(1)
  expect(result[0]?.code).toBe("SE301")
})

test("filterCourses returns all courses when universityId is empty or all", () => {
  const resultAll = filterCourses(SAMPLE_COURSES, {
    universityId: "__all__",
  })
  expect(resultAll).toHaveLength(SAMPLE_COURSES.length)

  const resultNull = filterCourses(SAMPLE_COURSES, {
    universityId: null,
  })
  expect(resultNull).toHaveLength(SAMPLE_COURSES.length)
})

test("filterCourses filters by departmentId", () => {
  const result = filterCourses(SAMPLE_COURSES, {
    departmentId: "d-math",
  })
  expect(result).toHaveLength(1)
  expect(result[0]?.code).toBe("MATH101")
})

test("filterCourses filters case-insensitively by search query in code or name", () => {
  const byCode = filterCourses(SAMPLE_COURSES, {
    searchQuery: "cs2",
  })
  expect(byCode).toHaveLength(1)
  expect(byCode[0]?.code).toBe("CS201")

  const byName = filterCourses(SAMPLE_COURSES, {
    searchQuery: "structures",
  })
  expect(byName).toHaveLength(1)
  expect(byName[0]?.code).toBe("CS201")

  const trimmed = filterCourses(SAMPLE_COURSES, {
    searchQuery: "  calculus  ",
  })
  expect(trimmed).toHaveLength(1)
  expect(trimmed[0]?.code).toBe("MATH101")
})

test("filterCourses sorts by code-asc", () => {
  const result = filterCourses(SAMPLE_COURSES, {
    sortBy: "code-asc",
  })
  expect(result.map((c) => c.code)).toEqual([
    "AST101",
    "CS101",
    "CS201",
    "MATH101",
    "SE301",
  ])
})

test("filterCourses sorts by materials-desc", () => {
  const result = filterCourses(SAMPLE_COURSES, {
    sortBy: "materials-desc",
  })
  expect(result.map((c) => c.code)).toEqual([
    "SE301",
    "CS101",
    "MATH101",
    "AST101",
    "CS201",
  ]) // 28, 15, 9, 0 (AST), 0 (CS)
})

test("filterCourses sorts by qa-desc", () => {
  const result = filterCourses(SAMPLE_COURSES, {
    sortBy: "qa-desc",
  })
  expect(result.map((c) => c.code)).toEqual([
    "CS101",
    "SE301",
    "CS201",
    "AST101",
    "MATH101",
  ]) // 22, 14, 8, 0 (AST), 0 (MATH)
})

test("getAvailableDepartments scopes departments to the selected university", () => {
  const aauDepts = getAvailableDepartments(SAMPLE_DEPARTMENTS, "u-aau")
  expect(aauDepts).toHaveLength(3)
  expect(aauDepts.map((d) => d.id)).toEqual(["d-cs", "d-math", "d-phys"])

  const astuDepts = getAvailableDepartments(SAMPLE_DEPARTMENTS, "u-astu")
  expect(astuDepts).toHaveLength(1)
  expect(astuDepts[0]?.id).toBe("d-se")

  const allDepts = getAvailableDepartments(SAMPLE_DEPARTMENTS, "__all__")
  expect(allDepts).toHaveLength(SAMPLE_DEPARTMENTS.length)
})

test("isDepartmentCompatibleWithUniversity checks department university ownership", () => {
  expect(
    isDepartmentCompatibleWithUniversity(SAMPLE_DEPARTMENTS, "d-cs", "u-aau")
  ).toBe(true)
  expect(
    isDepartmentCompatibleWithUniversity(SAMPLE_DEPARTMENTS, "d-se", "u-aau")
  ).toBe(false)
  expect(
    isDepartmentCompatibleWithUniversity(SAMPLE_DEPARTMENTS, "d-cs", "__all__")
  ).toBe(true)
})

test("formatMaterialsCount produces correct labels and zero flag for edge cases", () => {
  expect(formatMaterialsCount(0)).toEqual({
    label: "0 materials",
    count: 0,
    isZero: true,
  })
  expect(formatMaterialsCount(1)).toEqual({
    label: "1 material",
    count: 1,
    isZero: false,
  })
  expect(formatMaterialsCount(14)).toEqual({
    label: "14 materials",
    count: 14,
    isZero: false,
  })
})

test("formatQuestionsCount produces correct labels and zero flag for edge cases", () => {
  expect(formatQuestionsCount(0)).toEqual({
    label: "0 Q&As",
    count: 0,
    isZero: true,
  })
  expect(formatQuestionsCount(1)).toEqual({
    label: "1 Q&A",
    count: 1,
    isZero: false,
  })
  expect(formatQuestionsCount(8)).toEqual({
    label: "8 Q&As",
    count: 8,
    isZero: false,
  })
})

test("filterCourses processes live CourseSummary catalog with cascading filters, sort, and search", () => {
  const liveCourses: CourseSummary[] = [
    {
      id: "live-1",
      name: "Compilers",
      code: "CS401",
      universityId: "uni-1",
      universityName: "University One",
      departmentId: "dept-cs",
      departmentName: "Computer Science",
      materialsCount: 5,
      questionsCount: 12,
    },
    {
      id: "live-2",
      name: "Operating Systems",
      code: "CS301",
      universityId: "uni-1",
      universityName: "University One",
      departmentId: "dept-cs",
      departmentName: "Computer Science",
      materialsCount: 20,
      questionsCount: 4,
    },
    {
      id: "live-3",
      name: "Linear Algebra",
      code: "MATH201",
      universityId: "uni-2",
      universityName: "University Two",
      departmentId: "dept-math",
      departmentName: "Mathematics",
      materialsCount: 1,
      questionsCount: 0,
    },
  ]

  // Filter by university
  const filteredUni = filterCourses(liveCourses, { universityId: "uni-1" })
  expect(filteredUni).toHaveLength(2)
  expect(filteredUni.map((c) => c.code).sort()).toEqual(["CS301", "CS401"])

  // Filter by department
  const filteredDept = filterCourses(liveCourses, { departmentId: "dept-math" })
  expect(filteredDept).toHaveLength(1)
  expect(filteredDept[0]?.code).toBe("MATH201")

  // Live text search by code and name
  const searchedCode = filterCourses(liveCourses, { searchQuery: "cs3" })
  expect(searchedCode).toHaveLength(1)
  expect(searchedCode[0]?.code).toBe("CS301")

  const searchedName = filterCourses(liveCourses, { searchQuery: "linear" })
  expect(searchedName).toHaveLength(1)
  expect(searchedName[0]?.code).toBe("MATH201")

  // Sorting
  const sortedMaterials = filterCourses(liveCourses, {
    sortBy: "materials-desc",
  })
  expect(sortedMaterials[0]?.code).toBe("CS301")
  expect(sortedMaterials[0]?.materialsCount).toBe(20)

  const sortedQA = filterCourses(liveCourses, { sortBy: "qa-desc" })
  expect(sortedQA[0]?.code).toBe("CS401")
  expect(sortedQA[0]?.questionsCount).toBe(12)
})

test("filterCourseMaterialsByType filters materials by type and handles all", () => {
  const materials: ScopedMaterialItem[] = [
    {
      id: "m1",
      title: "Lecture Notes 1",
      courseMaterialType: "notes",
      academicPeriod: "2026/2027 semester 1",
      fileName: "notes.pdf",
      fileSize: 1024,
      mimeType: "application/pdf",
      createdAt: new Date(),
    },
    {
      id: "m2",
      title: "Slide Deck 1",
      courseMaterialType: "slides",
      academicPeriod: "2026/2027 semester 1",
      fileName: "slides.pdf",
      fileSize: 2048,
      mimeType: "application/pdf",
      createdAt: new Date(),
    },
    {
      id: "m3",
      title: "Midterm Exam 2025",
      courseMaterialType: "exam",
      academicPeriod: "2025/2026 semester 1",
      fileName: "midterm.pdf",
      fileSize: 4096,
      mimeType: "application/pdf",
      createdAt: new Date(),
    },
  ]

  expect(filterCourseMaterialsByType(materials, "notes")).toHaveLength(1)
  expect(filterCourseMaterialsByType(materials, "notes")[0]?.id).toBe("m1")
  expect(filterCourseMaterialsByType(materials, "slides")).toHaveLength(1)
  expect(filterCourseMaterialsByType(materials, "slides")[0]?.id).toBe("m2")
  expect(filterCourseMaterialsByType(materials, "exam")).toHaveLength(1)
  expect(filterCourseMaterialsByType(materials, "exam")[0]?.id).toBe("m3")
  expect(filterCourseMaterialsByType(materials, "all")).toHaveLength(3)
  expect(filterCourseMaterialsByType(materials, null)).toHaveLength(3)
})

test("getCourseDetailsEmptyState provides contextual copy per tab and filter", () => {
  const materialsEmpty = getCourseDetailsEmptyState("materials", "CS201")
  expect(materialsEmpty.title).toContain("CS201")
  expect(materialsEmpty.description).toContain("lecture notes")
  expect(materialsEmpty.actionLabel).toBe("Upload Course Material")

  const filterEmpty = getCourseDetailsEmptyState("materials", "CS201", "exam")
  expect(filterEmpty.title).toBe("No exam uploaded for CS201 yet.")
  expect(filterEmpty.description).toContain("exam")

  const qaEmpty = getCourseDetailsEmptyState("qa", "CS201")
  expect(qaEmpty.title).toContain("CS201")
  expect(qaEmpty.description).toContain("clarification")
  expect(qaEmpty.description).not.toContain("topic")
  expect(qaEmpty.actionLabel).toBe("Ask a Question")
})
