import { describe, expect, it } from "vitest"

describe("@gibiverse/shared subpath exports", () => {
  it("resolves ./types and provides domain type definitions", async () => {
    const typesModule = await import("@gibiverse/shared/types")
    expect(typesModule).toBeTypeOf("object")
    expect(typesModule.voteTargetTypeSchema).toBeDefined()
    expect(typesModule.voteValueSchema).toBeDefined()
    expect(typesModule.currentVoteSchema).toBeDefined()
    expect(typesModule.castVoteSchema).toBeDefined()
    expect(typesModule.questionSortSchema).toBeDefined()
    expect(typesModule.askQuestionSchema).toBeDefined()
    expect(typesModule.postAnswerSchema).toBeDefined()
    expect(typesModule.acceptAnswerSchema).toBeDefined()
    expect(typesModule.courseMaterialTypeSchema).toBeDefined()
    expect(typesModule.academicPeriodOptions).toBeDefined()
    expect(typesModule.courseMaterialTypeOptions).toBeDefined()
    expect(typesModule.courseMaterialTypePillLabels).toBeDefined()
    expect(
      // @ts-expect-error resourceTypeSchema should not exist
      typesModule.resourceTypeSchema
    ).toBeUndefined()
    expect(typesModule.MAX_FILE_SIZE_MB).toBe(50)
    expect(typesModule.MAX_FILE_SIZE_BYTES).toBe(50 * 1024 * 1024)
    expect(typesModule.ALLOWED_EXTENSIONS).toBeDefined()
    expect(typesModule.ALLOWED_MIME_TYPES).toBeDefined()
  })

  it("resolves ./validation and provides validation schemas", async () => {
    const validationModule = await import("@gibiverse/shared/validation")
    expect(validationModule).toBeTruthy()
    expect(validationModule.academicPeriodSchema).toBeDefined()
    expect(validationModule.semesterSchema).toBeDefined()
    expect(validationModule.voteTargetTypeSchema).toBeDefined()
    expect(validationModule.voteValueSchema).toBeDefined()
    expect(validationModule.currentVoteSchema).toBeDefined()
    expect(validationModule.castVoteSchema).toBeDefined()
    expect(validationModule.questionSortSchema).toBeDefined()
    expect(validationModule.askQuestionSchema).toBeDefined()
    expect(validationModule.postAnswerSchema).toBeDefined()
    expect(validationModule.acceptAnswerSchema).toBeDefined()
    expect(validationModule.courseMaterialTypeSchema).toBeDefined()
    expect(validationModule.listCourseMaterialsQuerySchema).toBeDefined()
    expect(validationModule.uploadCourseMaterialSchema).toBeDefined()
    expect(validationModule.departmentQuerySchema).toBeDefined()
    expect(validationModule.courseQuerySchema).toBeDefined()
    expect(validationModule.listQuestionsQuerySchema).toBeDefined()
    expect(
      // @ts-expect-error uploadResourceSchema should not exist
      validationModule.uploadResourceSchema
    ).toBeUndefined()

    expect(
      validationModule.academicPeriodSchema.safeParse("2026/2027 semester 1")
        .success
    ).toBe(true)
    expect(
      validationModule.academicPeriodSchema.safeParse("invalid").success
    ).toBe(false)
  })

  it("resolves ./utils and provides domain utilities", async () => {
    const utilsModule = await import("@gibiverse/shared/utils")
    expect(utilsModule).toBeTruthy()
    expect(utilsModule.formatAcademicPeriod).toBeTypeOf("function")
    expect(utilsModule.calculateVoteTransition).toBeTypeOf("function")
    expect(utilsModule.formatBytes).toBeTypeOf("function")

    expect(utilsModule.formatAcademicPeriod("2026/2027 semester 1")).toBe(
      "2026/2027 Semester 1"
    )
    expect(utilsModule.formatAcademicPeriod("2026/2027 summer")).toBe(
      "2026/2027 Summer"
    )

    expect(utilsModule.calculateVoteTransition(null, 1)).toEqual({
      nextVote: 1,
      scoreDelta: 1,
    })
  })
})
