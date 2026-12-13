import { expect, test } from "vitest"
import { NextRequest } from "next/server.js"
import { proxy } from "../../proxy"

test("Authenticated student visiting /sign-in is redirected to /", () => {
  const req = new NextRequest("http://localhost:3000/sign-in", {
    headers: {
      cookie: "better-auth.session_token=test-token-12345",
    },
  })

  const res = proxy(req)
  expect(res.status).toBe(307)
  expect(res.headers.get("location")).toBe("http://localhost:3000/")
})

test("Authenticated student visiting /sign-up is redirected to /", () => {
  const req = new NextRequest("http://localhost:3000/sign-up", {
    headers: {
      cookie: "better-auth.session_token=test-token-12345",
    },
  })

  const res = proxy(req)
  expect(res.status).toBe(307)
  expect(res.headers.get("location")).toBe("http://localhost:3000/")
})

test("Unauthenticated student visiting protected action is redirected to /sign-in with callbackUrl", () => {
  const req = new NextRequest(
    "http://localhost:3000/course-materials/upload?course=CS101"
  )
  const res = proxy(req)

  expect(res.status).toBe(307)
  const location = res.headers.get("location")
  expect(location).toBeTruthy()
  expect(location).toMatch(/\/sign-in\?callbackUrl=/)
  expect(location).toContain(
    encodeURIComponent("/course-materials/upload?course=CS101")
  )
})

test("Unauthenticated student visiting /sign-in is allowed through", () => {
  const req = new NextRequest("http://localhost:3000/sign-in")
  const res = proxy(req)

  // Returns next() with no redirect
  expect(res.headers.get("location")).toBeNull()
})
