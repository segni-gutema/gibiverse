import { describe, expect, it } from "vitest"
import {
  voteTargetTypeSchema,
  voteValueSchema,
  currentVoteSchema,
  castVoteSchema,
} from "../../src/types/index.js"
import {
  calculateVoteTransition,
  type VoteTransition,
} from "../../src/utils/index.js"

describe("Vote schemas", () => {
  it("voteTargetTypeSchema validates question and answer, rejects invalid strings", () => {
    expect(voteTargetTypeSchema.safeParse("question").success).toBe(true)
    expect(voteTargetTypeSchema.safeParse("answer").success).toBe(true)
    expect(voteTargetTypeSchema.safeParse("resource").success).toBe(false)
    expect(voteTargetTypeSchema.safeParse("").success).toBe(false)
    expect(voteTargetTypeSchema.safeParse("   ").success).toBe(false)
    expect(voteTargetTypeSchema.safeParse(null).success).toBe(false)
  })

  it("voteValueSchema validates 1 and -1, rejects other values", () => {
    expect(voteValueSchema.safeParse(1).success).toBe(true)
    expect(voteValueSchema.safeParse(-1).success).toBe(true)
    expect(voteValueSchema.safeParse(0).success).toBe(false)
    expect(voteValueSchema.safeParse(2).success).toBe(false)
    expect(voteValueSchema.safeParse(-2).success).toBe(false)
    expect(voteValueSchema.safeParse("1").success).toBe(false)
    expect(voteValueSchema.safeParse(null).success).toBe(false)
  })

  it("currentVoteSchema validates 1, -1, and null", () => {
    expect(currentVoteSchema.safeParse(1).success).toBe(true)
    expect(currentVoteSchema.safeParse(-1).success).toBe(true)
    expect(currentVoteSchema.safeParse(null).success).toBe(true)
    expect(currentVoteSchema.safeParse(0).success).toBe(false)
    expect(currentVoteSchema.safeParse(undefined).success).toBe(false)
  })

  it("castVoteSchema validates Vote payload at route boundary", () => {
    const validPayload = {
      targetType: "question",
      targetId: "question-uuid-123",
      value: 1,
    }
    const result = castVoteSchema.safeParse(validPayload)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data).toEqual(validPayload)
    }

    expect(
      castVoteSchema.safeParse({
        targetType: "question",
        targetId: "",
        value: 1,
      }).success
    ).toBe(false)
    expect(
      castVoteSchema.safeParse({
        targetType: "question",
        targetId: "   ",
        value: 1,
      }).success
    ).toBe(false)
    expect(
      castVoteSchema.safeParse({
        targetType: "comment",
        targetId: "abc",
        value: 1,
      }).success
    ).toBe(false)
    expect(
      castVoteSchema.safeParse({
        targetType: "answer",
        targetId: "abc",
        value: 0,
      }).success
    ).toBe(false)
  })
})

describe("calculateVoteTransition", () => {
  it.each<{
    currentVote: 1 | -1 | null
    incomingVote: 1 | -1
    expected: VoteTransition
    label: string
  }>([
    {
      currentVote: null,
      incomingVote: 1,
      expected: { nextVote: 1, scoreDelta: 1 },
      label: "neutral -> upvote (+1)",
    },
    {
      currentVote: null,
      incomingVote: -1,
      expected: { nextVote: -1, scoreDelta: -1 },
      label: "neutral -> downvote (-1)",
    },
    {
      currentVote: 1,
      incomingVote: 1,
      expected: { nextVote: null, scoreDelta: -1 },
      label: "upvote toggle off (-1)",
    },
    {
      currentVote: -1,
      incomingVote: -1,
      expected: { nextVote: null, scoreDelta: 1 },
      label: "downvote toggle off (+1)",
    },
    {
      currentVote: 1,
      incomingVote: -1,
      expected: { nextVote: -1, scoreDelta: -2 },
      label: "upvote -> downvote switch (-2)",
    },
    {
      currentVote: -1,
      incomingVote: 1,
      expected: { nextVote: 1, scoreDelta: 2 },
      label: "downvote -> upvote switch (+2)",
    },
  ])("handles $label", ({ currentVote, incomingVote, expected }) => {
    expect(calculateVoteTransition(currentVote, incomingVote)).toEqual(expected)
  })
})
