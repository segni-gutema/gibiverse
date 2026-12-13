import { expect, test } from "vitest"
import { NextRequest } from "next/server.js"
import { proxy } from "../../proxy"
import {
  getUploadSignInHref,
  UPLOAD_COURSE_MATERIAL_PATH,
} from "../../app/course-materials/presentation.js"

test("getUploadSignInHref encodes callback URL for upload", () => {
  expect(getUploadSignInHref()).toBe(
    `/sign-in?callbackUrl=${encodeURIComponent(UPLOAD_COURSE_MATERIAL_PATH)}`
  )
  expect(getUploadSignInHref("/course-materials")).toBe(
    `/sign-in?callbackUrl=${encodeURIComponent("/course-materials")}`
  )
})

test("Unauthenticated Upload Course Material deep link redirects to sign-in with callbackUrl", () => {
  const req = new NextRequest(
    `http://localhost:3000${UPLOAD_COURSE_MATERIAL_PATH}`
  )
  const res = proxy(req)

  expect(res.status).toBe(307)
  const location = res.headers.get("location")
  expect(location).toBeTruthy()
  expect(location).toMatch(/\/sign-in\?callbackUrl=/)
  expect(location).toContain(encodeURIComponent(UPLOAD_COURSE_MATERIAL_PATH))
})
