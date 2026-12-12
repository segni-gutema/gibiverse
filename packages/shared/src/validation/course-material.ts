import { z } from "zod"
import {
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  COURSE_MATERIAL_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  ACADEMIC_PERIOD_REGEX,
} from "../types/course-material"
import { formatBytes } from "../utils/course-material"
import { optionalQueryString } from "./common"

export const courseMaterialTypeSchema = z.enum(COURSE_MATERIAL_TYPES, {
  message: "Invalid course material type",
})

export const semesterSchema = z.union(
  [
    z.literal("1"),
    z.literal("2"),
    z.literal("summer"),
    z.literal(1).transform(() => "1" as const),
    z.literal(2).transform(() => "2" as const),
  ],
  {
    message: "Invalid semester",
  }
)

export const academicPeriodSchema = z
  .string()
  .trim()
  .regex(
    ACADEMIC_PERIOD_REGEX,
    "Invalid academic period format (expected e.g. '2026/2027 semester 1' or '2026/2027 summer')"
  )

export type FileLike = {
  name: string
  size: number
  type: string
}

export interface FileValidationResult {
  valid: boolean
  error?: string
}

export function validateFile(file: FileLike): FileValidationResult {
  if (file.size < 0) {
    return { valid: false, error: "File size cannot be negative." }
  }

  if (file.size === 0) {
    return { valid: false, error: "File is empty (0 bytes)." }
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size (${formatBytes(file.size)}) exceeds the maximum allowed limit of ${MAX_FILE_SIZE_MB} MB.`,
    }
  }

  const name = file.name.toLowerCase()
  const extension = "." + (name.split(".").pop() ?? "")
  const isAllowedExt = ALLOWED_EXTENSIONS.some((ext: string) =>
    name.endsWith(ext)
  )
  const isAllowedMime = (ALLOWED_MIME_TYPES as readonly string[]).includes(
    file.type
  )

  if (!isAllowedExt && !isAllowedMime) {
    return {
      valid: false,
      error: `Unsupported format (${extension || "unknown"}). Allowed formats: PDF, DOCX, PPTX, PNG, JPG, WebP.`,
    }
  }

  return { valid: true }
}

export const listCourseMaterialsQuerySchema = z.object({
  courseMaterialType: optionalQueryString.pipe(
    courseMaterialTypeSchema.optional()
  ),
  universityId: optionalQueryString,
  departmentId: optionalQueryString,
  courseId: optionalQueryString,
})

export type ListCourseMaterialsQuery = z.infer<
  typeof listCourseMaterialsQuerySchema
>

export const uploadCourseMaterialSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required"),
    courseId: z.string().trim().min(1, "Course is required"),
    courseMaterialType: courseMaterialTypeSchema,
    academicPeriod: academicPeriodSchema,
    file: z.custom<File>(
      (val) => typeof File !== "undefined" && val instanceof File,
      "File is required"
    ),
  })
  .superRefine((data, ctx) => {
    if (data.file && typeof data.file.size === "number") {
      const fileValidation = validateFile({
        name: data.file.name,
        size: data.file.size,
        type: data.file.type,
      })
      if (!fileValidation.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: fileValidation.error ?? "Invalid file",
          path: ["file"],
        })
      }
    }
  })

export type UploadCourseMaterialInput = z.infer<
  typeof uploadCourseMaterialSchema
>
