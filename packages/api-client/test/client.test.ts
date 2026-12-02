import test, { afterEach } from "node:test"
import assert from "node:assert/strict"
import { createClient, createServerClient } from "../src/index.js"

const originalFetch = globalThis.fetch
const originalApiUrl = process.env.API_URL
const hasOriginalLocation = "location" in globalThis
const originalLocation = (globalThis as { location?: unknown }).location

afterEach(() => {
  globalThis.fetch = originalFetch
  if (originalApiUrl === undefined) {
    delete process.env.API_URL
  } else {
    process.env.API_URL = originalApiUrl
  }
  if (hasOriginalLocation) {
    Object.defineProperty(globalThis, "location", {
      value: originalLocation,
      configurable: true,
      writable: true,
    })
  } else {
    delete (globalThis as { location?: unknown }).location
  }
})

function mockFetchCapture() {
  const calls: Array<{ url: string; headers: Headers }> = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url
    const headers = new Headers(
      init?.headers ?? (input instanceof Request ? input.headers : undefined)
    )
    calls.push({ url, headers })
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    })
  }) as typeof fetch
  return calls
}

test("createClient uses explicit baseUrl when provided", async () => {
  const calls = mockFetchCapture()
  const client = createClient("https://custom.example.com")
  await client.api.universities.$get()
  assert.equal(calls.length, 1)
  assert.ok(calls[0]!.url.startsWith("https://custom.example.com/"))
})

test("createClient prefers globalThis.location.origin in browser environments", async () => {
  const calls = mockFetchCapture()
  Object.defineProperty(globalThis, "location", {
    value: { origin: "https://web.example.com" },
    configurable: true,
    writable: true,
  })
  process.env.API_URL = "http://api.internal:9000"

  const client = createClient()
  await client.api.universities.$get()
  assert.equal(calls.length, 1)
  assert.ok(calls[0]!.url.startsWith("https://web.example.com/"))
})

test("createClient falls back to process.env.API_URL and localhost:8787 on server", async () => {
  const calls = mockFetchCapture()
  delete (globalThis as { location?: unknown }).location

  process.env.API_URL = "http://api.internal:9000"
  const envClient = createClient()
  await envClient.api.universities.$get()
  assert.ok(calls[0]!.url.startsWith("http://api.internal:9000/"))

  delete process.env.API_URL
  const defaultClient = createClient()
  await defaultClient.api.universities.$get()
  assert.ok(calls[1]!.url.startsWith("http://localhost:8787/"))
})

test("createServerClient forwards cookie header when provided", async () => {
  const calls = mockFetchCapture()
  const client = createServerClient(
    "better-auth.session_token=abc123",
    "http://localhost:8787"
  )
  await client.api.universities.$get()
  assert.equal(calls.length, 1)
  assert.equal(
    calls[0]!.headers.get("cookie"),
    "better-auth.session_token=abc123"
  )
})

test("createServerClient omits cookie header when null or undefined", async () => {
  const calls = mockFetchCapture()

  const nullClient = createServerClient(null, "http://localhost:8787")
  await nullClient.api.universities.$get()
  assert.equal(calls[0]!.headers.get("cookie"), null)

  const undefinedClient = createServerClient(undefined, "http://localhost:8787")
  await undefinedClient.api.universities.$get()
  assert.equal(calls[1]!.headers.get("cookie"), null)
})
