import { afterAll, afterEach, beforeAll } from "vitest"
import type { RequestHandler } from "msw"
import { setupServer } from "msw/node"

export const server = setupServer()

/**
 * Starts the shared MSW server for the current test file, resets request
 * handlers after every test for order-independent execution, and closes the
 * server when the file finishes.
 */
export function setupMswServer(...defaultHandlers: RequestHandler[]) {
  beforeAll(() => {
    server.resetHandlers(...defaultHandlers)
    server.listen({ onUnhandledFrame: "error" })
  })

  afterEach(() => {
    server.resetHandlers(...defaultHandlers)
  })

  afterAll(() => {
    server.close()
  })

  return server
}

/**
 * Creates a deferred promise so tests can hold an MSW handler open while
 * asserting loading indicators and disabled buttons without polling timers.
 */
export function createDeferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}
