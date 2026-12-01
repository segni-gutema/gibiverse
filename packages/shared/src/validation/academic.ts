import { z } from "zod"
import { optionalQueryString } from "./common"

export const departmentQuerySchema = z.object({
  universityId: optionalQueryString,
})

export type DepartmentQuery = z.infer<typeof departmentQuerySchema>

export const courseQuerySchema = z.object({
  universityId: optionalQueryString,
  departmentId: optionalQueryString,
})

export type CourseQuery = z.infer<typeof courseQuerySchema>
