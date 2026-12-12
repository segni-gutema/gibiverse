import { describe, expect, it } from "vitest"
import {
  COURSE_MATERIAL_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  courseMaterialTypePillLabels,
  courseMaterialTypeOptions,
  academicPeriodOptions,
} from "../../src/types/course-material.js"
import { formatBytes } from "../../src/utils/course-material.js"
import {
  courseMaterialTypeSchema,
  semesterSchema,
  validateFile,
  academicPeriodSchema,
  listCourseMaterialsQuerySchema,
  uploadCourseMaterialSchema,
} from "../../src/validation/course-material.js"

describe("Course Material types and constants", () => {
  it("defines expected COURSE_MATERIAL_TYPES domain values", () => {
    expect(COURSE_MATERIAL_TYPES).toEqual([
      "exam",
      "notes",
      "slides",
      "assignment",
      "lab",
      "other",
    ])
  })

  it("validates valid course material types and rejects invalid ones", () => {
    for (const type of COURSE_MATERIAL_TYPES) {
      expect(courseMaterialTypeSchema.safeParse(type).success).toBe(true)
    }
    expect(courseMaterialTypeSchema.safeParse("textbook").success).toBe(false)
    expect(courseMaterialTypeSchema.safeParse("").success).toBe(false)
    expect(courseMaterialTypeSchema.safeParse("   ").success).toBe(false)
    expect(courseMaterialTypeSchema.safeParse(null).success).toBe(false)
  })

  it("defines expected file size, extension, and MIME constants", () => {
    expect(MAX_FILE_SIZE_MB).toBe(50)
    expect(MAX_FILE_SIZE_BYTES).toBe(50 * 1024 * 1024)
    expect(ALLOWED_EXTENSIONS).toContain(".pdf")
    expect(ALLOWED_EXTENSIONS).toContain(".docx")
    expect(ALLOWED_EXTENSIONS).toContain(".pptx")
    expect(ALLOWED_EXTENSIONS).toContain(".png")
    expect(ALLOWED_EXTENSIONS).toContain(".jpg")
    expect(ALLOWED_EXTENSIONS).toContain(".jpeg")
    expect(ALLOWED_EXTENSIONS).toContain(".webp")
    expect(ALLOWED_MIME_TYPES).toContain("application/pdf")
    expect(ALLOWED_MIME_TYPES).toContain(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
  })

  it("defines course material options and pill labels", () => {
    expect(courseMaterialTypePillLabels.exam).toBe("Exam")
    expect(courseMaterialTypePillLabels.notes).toBe("Notes")
    expect(courseMaterialTypePillLabels.slides).toBe("Slides")
    expect(courseMaterialTypePillLabels.assignment).toBe("Assignment")
    expect(courseMaterialTypePillLabels.lab).toBe("Lab")
    expect(courseMaterialTypePillLabels.other).toBe("Other")

    expect(courseMaterialTypeOptions).toHaveLength(6)
    expect(courseMaterialTypeOptions.map((o) => o.value)).toEqual([
      ...COURSE_MATERIAL_TYPES,
    ])
  })
})

describe("semesterSchema", () => {
  it("accepts valid string and numeric semesters and normalizes numbers", () => {
    expect(semesterSchema.safeParse("1")).toEqual({ success: true, data: "1" })
    expect(semesterSchema.safeParse("2")).toEqual({ success: true, data: "2" })
    expect(semesterSchema.safeParse("summer")).toEqual({
      success: true,
      data: "summer",
    })
    expect(semesterSchema.safeParse(1)).toEqual({ success: true, data: "1" })
    expect(semesterSchema.safeParse(2)).toEqual({ success: true, data: "2" })
  })

  it("rejects out-of-range or invalid semesters", () => {
    for (const invalid of ["0", "3", 0, 3, "fall", "spring", "", "   ", null]) {
      expect(semesterSchema.safeParse(invalid).success).toBe(false)
    }
  })
})

describe("academicPeriodSchema and academicPeriodOptions", () => {
  it("validates well-formed Academic Period strings including trimmed input", () => {
    const validPeriods = [
      "2000/2001 semester 1",
      "2025/2026 semester 1",
      "2026/2027 semester 1",
      "2026/2027 semester 2",
      "2026/2027 summer",
      "2099/2100 summer",
      "  2026/2027 semester 1  ",
    ]
    for (const period of validPeriods) {
      expect(academicPeriodSchema.safeParse(period).success).toBe(true)
    }
  })

  it("rejects malformed Academic Period formats, semesters, and years", () => {
    const invalidPeriods = [
      "",
      "   ",
      "invalid",
      "2026",
      "2026/2027",
      "2026-2027 semester 1",
      "2026/2027 semester 0",
      "2026/2027 semester 3",
      "2026/2027 Semester 1",
      "2026/2027 Summer",
      "2026/2027 fall",
      "2026/2027 spring",
      "26/2027 semester 1",
      "2026/27 semester 1",
      "20260/2027 semester 1",
      "2026/20270 semester 1",
      "abcd/efgh semester 1",
      "2026/2027  semester 1",
    ]
    for (const invalid of invalidPeriods) {
      expect(academicPeriodSchema.safeParse(invalid).success).toBe(false)
    }
  })

  it("generates curated rolling Academic Period options", () => {
    const fixedDate = new Date(2026, 0, 1)
    const options = academicPeriodOptions(fixedDate)
    expect(options).toHaveLength(18) // 6 years * 3 terms
    expect(options[0]?.value).toBe("2026/2027 semester 1")
    expect(options[1]?.value).toBe("2026/2027 semester 2")
    expect(options[2]?.value).toBe("2026/2027 summer")
    expect(options[options.length - 1]?.value).toBe("2021/2022 summer")
  })
})

describe("formatBytes", () => {
  it("formats byte numbers accurately", () => {
    expect(formatBytes(0)).toBe("0 B")
    expect(formatBytes(512)).toBe("512 B")
    expect(formatBytes(1024)).toBe("1 KB")
    expect(formatBytes(1536)).toBe("1.5 KB")
    expect(formatBytes(50 * 1024 * 1024)).toBe("50 MB")
    expect(formatBytes(1024 * 1024 * 1024)).toBe("1 GB")
  })
})

describe("validateFile", () => {
  it("rejects empty and negative file sizes", () => {
    const emptyRes = validateFile({
      name: "notes.pdf",
      size: 0,
      type: "application/pdf",
    })
    expect(emptyRes.valid).toBe(false)
    expect(emptyRes.error ?? "").toMatch(/empty/i)

    const negativeRes = validateFile({
      name: "notes.pdf",
      size: -1,
      type: "application/pdf",
    })
    expect(negativeRes.valid).toBe(false)
    expect(negativeRes.error ?? "").toMatch(/negative/i)
  })

  it("accepts exact maximum file size and rejects over-limit files", () => {
    const exactMax = validateFile({
      name: "exact-max.pdf",
      size: MAX_FILE_SIZE_BYTES,
      type: "application/pdf",
    })
    expect(exactMax.valid).toBe(true)

    const overRes = validateFile({
      name: "huge.pdf",
      size: MAX_FILE_SIZE_BYTES + 1,
      type: "application/pdf",
    })
    expect(overRes.valid).toBe(false)
    expect(overRes.error ?? "").toMatch(
      /exceeds the maximum allowed limit of 50 MB/i
    )
  })

  it("enforces allowed extensions and MIME types", () => {
    for (const ext of ALLOWED_EXTENSIONS) {
      expect(
        validateFile({
          name: `material${ext}`,
          size: 1024,
          type: "",
        }).valid
      ).toBe(true)
    }

    for (const mime of ALLOWED_MIME_TYPES) {
      expect(
        validateFile({
          name: "material-without-ext",
          size: 1024,
          type: mime,
        }).valid
      ).toBe(true)
    }

    const uppercaseExt = validateFile({
      name: "EXAM_FINAL.PDF",
      size: 2048,
      type: "",
    })
    expect(uppercaseExt.valid).toBe(true)

    const specialCharsName = validateFile({
      name: "CS-101 Midtërm (2026) #1 & Notes!.pdf",
      size: 2048,
      type: "application/pdf",
    })
    expect(specialCharsName.valid).toBe(true)

    const exeRes = validateFile({
      name: "virus.exe",
      size: 1024,
      type: "application/x-msdownload",
    })
    expect(exeRes.valid).toBe(false)
    expect(exeRes.error ?? "").toMatch(/unsupported format/i)

    const noExtBadMime = validateFile({
      name: "README",
      size: 1024,
      type: "text/plain",
    })
    expect(noExtBadMime.valid).toBe(false)
    expect(noExtBadMime.error ?? "").toMatch(/unsupported format/i)
  })
})

describe("listCourseMaterialsQuerySchema", () => {
  it("validates queries with universityId, departmentId, and courseMaterialType", () => {
    const valid = listCourseMaterialsQuerySchema.safeParse({
      courseMaterialType: "exam",
      universityId: "uni_1",
      departmentId: "dept_cs",
      courseId: "course_1",
    })
    expect(valid.success).toBe(true)
    if (valid.success) {
      expect(valid.data).toEqual({
        courseMaterialType: "exam",
        universityId: "uni_1",
        departmentId: "dept_cs",
        courseId: "course_1",
      })
    }

    const blanks = listCourseMaterialsQuerySchema.safeParse({
      courseMaterialType: "   ",
      universityId: "",
      departmentId: "  ",
      courseId: "",
    })
    expect(blanks.success).toBe(true)
    if (blanks.success) {
      expect(blanks.data).toEqual({
        courseMaterialType: undefined,
        universityId: undefined,
        departmentId: undefined,
        courseId: undefined,
      })
    }

    expect(
      listCourseMaterialsQuerySchema.safeParse({
        courseMaterialType: "invalid-type",
      }).success
    ).toBe(false)
  })
})

describe("uploadCourseMaterialSchema", () => {
  it("requires academicPeriod, non-empty title/courseId, and file", () => {
    const missingFile = uploadCourseMaterialSchema.safeParse({
      title: "Midterm Exam 2024",
      courseId: "course_1",
      courseMaterialType: "exam",
      academicPeriod: "2024/2025 semester 1",
    })
    expect(missingFile.success).toBe(false)
    if (!missingFile.success) {
      expect(missingFile.error.issues[0]?.path[0]).toBe("file")
    }

    const invalidPeriod = uploadCourseMaterialSchema.safeParse({
      title: "Midterm Exam 2024",
      courseId: "course_1",
      courseMaterialType: "exam",
      academicPeriod: "invalid-period",
    })
    expect(invalidPeriod.success).toBe(false)
    if (!invalidPeriod.success) {
      expect(
        invalidPeriod.error.issues.some((i) => i.path[0] === "academicPeriod")
      ).toBe(true)
    }

    const whitespaceTitle = uploadCourseMaterialSchema.safeParse({
      title: "   ",
      courseId: "   ",
      courseMaterialType: "notes",
      academicPeriod: "2025/2026 semester 2",
    })
    expect(whitespaceTitle.success).toBe(false)
    if (!whitespaceTitle.success) {
      const paths = whitespaceTitle.error.issues.map((i) => i.path[0])
      expect(paths).toContain("title")
      expect(paths).toContain("courseId")
    }
  })

  it("accepts a valid File instance with special characters in title", () => {
    const file = new File(["pdf-bytes"], "notes.pdf", {
      type: "application/pdf",
    })
    const result = uploadCourseMaterialSchema.safeParse({
      title: "  Data Structures — Trees & Graphs (Week 4) #notes  ",
      courseId: "  course_1  ",
      courseMaterialType: "notes",
      academicPeriod: "2025/2026 semester 2",
      file,
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.title).toBe(
        "Data Structures — Trees & Graphs (Week 4) #notes"
      )
      expect(result.data.courseId).toBe("course_1")
    }
  })

  it("rejects empty or unsupported File instances", () => {
    const emptyFile = new File([], "empty.pdf", { type: "application/pdf" })
    const emptyResult = uploadCourseMaterialSchema.safeParse({
      title: "Empty PDF",
      courseId: "course_1",
      courseMaterialType: "notes",
      academicPeriod: "2025/2026 semester 1",
      file: emptyFile,
    })
    expect(emptyResult.success).toBe(false)

    const badFile = new File(["data"], "script.sh", {
      type: "application/x-sh",
    })
    const badResult = uploadCourseMaterialSchema.safeParse({
      title: "Bad File",
      courseId: "course_1",
      courseMaterialType: "other",
      academicPeriod: "2025/2026 summer",
      file: badFile,
    })
    expect(badResult.success).toBe(false)
  })
})
