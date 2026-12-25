/**
 * Shared domain types foundation for Gibiverse.
 */
export type AcademicPeriod = string

export * from "./account"
export * from "./dashboard"
export * from "./qa"
export * from "./search"
export * from "./pagination"
export * from "./attachment"
export * from "./course-material"
export * from "./academic"

// Subpath compatibility: re-export validation schemas and inferred types from ./validation
export * from "../validation/account"
export * from "../validation/dashboard"
export * from "../validation/qa"
export * from "../validation/search"
export * from "../validation/attachment"
export * from "../validation/course-material"
export * from "../validation/academic"
