import { expect, test } from "vitest"
import { NextRequest } from "next/server.js"
import { proxy } from "../../proxy"
import {
  ASK_QUESTION_PATH,
  buildAskQuestionHref,
  getAskSignInHref,
} from "../../app/questions/presentation.js"

test("getAskSignInHref encodes callback URL for ask question", () => {
  expect(getAskSignInHref()).toBe(
    `/sign-in?callbackUrl=${encodeURIComponent(ASK_QUESTION_PATH)}`
  )
  expect(getAskSignInHref("/questions")).toBe(
    `/sign-in?callbackUrl=${encodeURIComponent("/questions")}`
  )
})

test("buildAskQuestionHref carries Course prefill query parameters", () => {
  expect(buildAskQuestionHref()).toBe("/questions/ask")
  expect(
    buildAskQuestionHref({
      initialCourseId: "course_cs201",
      initialUniversityId: "uni_demo",
    })
  ).toBe("/questions/ask?courseId=course_cs201&universityId=uni_demo")
})

test("Unauthenticated Ask a Question deep link redirects to sign-in with callbackUrl", () => {
  const req = new NextRequest(`http://localhost:3000${ASK_QUESTION_PATH}`)
  const res = proxy(req)

  expect(res.status).toBe(307)
  const location = res.headers.get("location")
  expect(location).toBeTruthy()
  expect(location).toMatch(/\/sign-in\?callbackUrl=/)
  expect(location).toContain(encodeURIComponent(ASK_QUESTION_PATH))
})
