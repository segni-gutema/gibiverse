import { expect, test } from "vitest"
import { calculateVoteTransition } from "@gibiverse/shared/utils"
import { buildSignInRedirectUrl } from "../../components/vote-helpers.js"

test("calculateVoteTransition handles initial vote from neutral (null)", () => {
  // Neutral to upvote
  expect(calculateVoteTransition(null, 1)).toEqual({
    nextVote: 1,
    scoreDelta: 1,
  })

  // Neutral to downvote
  expect(calculateVoteTransition(null, -1)).toEqual({
    nextVote: -1,
    scoreDelta: -1,
  })
})

test("calculateVoteTransition handles toggle off by re-clicking active vote", () => {
  // Active upvote clicked again -> neutral
  expect(calculateVoteTransition(1, 1)).toEqual({
    nextVote: null,
    scoreDelta: -1,
  })

  // Active downvote clicked again -> neutral
  expect(calculateVoteTransition(-1, -1)).toEqual({
    nextVote: null,
    scoreDelta: 1,
  })
})

test("calculateVoteTransition handles switching vote direction", () => {
  // Upvote to downvote -> net delta -2
  expect(calculateVoteTransition(1, -1)).toEqual({
    nextVote: -1,
    scoreDelta: -2,
  })

  // Downvote to upvote -> net delta +2
  expect(calculateVoteTransition(-1, 1)).toEqual({
    nextVote: 1,
    scoreDelta: 2,
  })
})

test("buildSignInRedirectUrl properly formats sign-in redirect with callbackUrl", () => {
  expect(buildSignInRedirectUrl("/questions/123")).toBe(
    "/sign-in?callbackUrl=%2Fquestions%2F123"
  )
  expect(buildSignInRedirectUrl("/questions?sort=most_voted")).toBe(
    "/sign-in?callbackUrl=%2Fquestions%3Fsort%3Dmost_voted"
  )
})
