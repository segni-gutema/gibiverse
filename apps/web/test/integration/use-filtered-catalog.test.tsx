import { act, renderHook } from "@testing-library/react"
import { expect, test } from "vitest"
import { useFilteredCatalog } from "../../hooks/use-filtered-catalog.js"

type Item = {
  id: string
  name: string
}

type Filters = {
  query: string | null
}

test("useFilteredCatalog initializes with initialData and does not fetch on mount", () => {
  let fetchCalls = 0
  const initialData: Item[] = [{ id: "1", name: "Item 1" }]
  const initialFilters: Filters = { query: null }

  const { result } = renderHook(() =>
    useFilteredCatalog<Item, Filters>({
      initialData,
      initialFilters,
      fetcher: async () => {
        fetchCalls++
        return []
      },
      isDefaultFilter: (f) => f.query === null,
    })
  )

  expect(result.current.data).toEqual(initialData)
  expect(result.current.filters).toEqual(initialFilters)
  expect(result.current.isLoading).toBe(false)
  expect(result.current.error).toBeNull()
  expect(result.current.hasActiveFilters).toBe(false)
  expect(fetchCalls).toBe(0)
})

test("useFilteredCatalog fetches updated data when filters change and updates hasActiveFilters", async () => {
  const initialData: Item[] = [{ id: "1", name: "Item 1" }]
  const filteredData: Item[] = [{ id: "2", name: "Filtered" }]
  const seenFilters: Filters[] = []

  const { result } = renderHook(() =>
    useFilteredCatalog<Item, Filters>({
      initialData,
      initialFilters: { query: null },
      fetcher: async (filters) => {
        seenFilters.push(filters)
        return filteredData
      },
      isDefaultFilter: (f) => f.query === null,
    })
  )

  await act(async () => {
    result.current.setFilters({ query: "math" })
  })

  expect(seenFilters).toEqual([{ query: "math" }])
  expect(result.current.data).toEqual(filteredData)
  expect(result.current.isLoading).toBe(false)
  expect(result.current.error).toBeNull()
  expect(result.current.hasActiveFilters).toBe(true)
})

test("useFilteredCatalog aborts previous in-flight request when filters change rapidly", async () => {
  const signals: AbortSignal[] = []
  let resolveFirst!: (items: Item[]) => void
  let resolveSecond!: (items: Item[]) => void

  const { result } = renderHook(() =>
    useFilteredCatalog<Item, Filters>({
      initialData: [{ id: "0", name: "Initial" }],
      initialFilters: { query: null },
      fetcher: (filters, signal) => {
        signals.push(signal)
        if (filters.query === "first") {
          return new Promise<Item[]>((resolve) => {
            resolveFirst = resolve
          })
        }
        return new Promise<Item[]>((resolve) => {
          resolveSecond = resolve
        })
      },
      isDefaultFilter: (f) => f.query === null,
    })
  )

  await act(async () => {
    result.current.setFilters({ query: "first" })
  })
  expect(signals).toHaveLength(1)
  expect(signals[0]!.aborted).toBe(false)
  expect(result.current.isLoading).toBe(true)

  await act(async () => {
    result.current.setFilters({ query: "second" })
  })
  expect(signals).toHaveLength(2)
  expect(signals[0]!.aborted).toBe(true)
  expect(signals[1]!.aborted).toBe(false)

  // Resolving the aborted first request must not overwrite state
  await act(async () => {
    resolveFirst([{ id: "stale", name: "Stale" }])
  })
  expect(result.current.data).toEqual([{ id: "0", name: "Initial" }])

  // Resolving the second request updates data and clears loading
  await act(async () => {
    resolveSecond([{ id: "2", name: "Fresh" }])
  })
  expect(result.current.data).toEqual([{ id: "2", name: "Fresh" }])
  expect(result.current.isLoading).toBe(false)
})

test("useFilteredCatalog surfaces error when fetcher rejects", async () => {
  const { result } = renderHook(() =>
    useFilteredCatalog<Item, Filters>({
      initialData: [{ id: "1", name: "Item 1" }],
      initialFilters: { query: null },
      fetcher: async () => {
        throw new Error("Could not load catalog")
      },
      isDefaultFilter: (f) => f.query === null,
    })
  )

  await act(async () => {
    result.current.setFilters({ query: "fail" })
  })

  expect(result.current.error).toBe("Could not load catalog")
  expect(result.current.isLoading).toBe(false)
  expect(result.current.data).toEqual([{ id: "1", name: "Item 1" }])
})

test("useFilteredCatalog resetFilters restores initialFilters and refetches", async () => {
  const initialData: Item[] = [{ id: "1", name: "Initial" }]
  const seenFilters: Filters[] = []

  const { result } = renderHook(() =>
    useFilteredCatalog<Item, Filters>({
      initialData,
      initialFilters: { query: null },
      fetcher: async (filters) => {
        seenFilters.push(filters)
        return filters.query ? [{ id: "2", name: "Filtered" }] : initialData
      },
      isDefaultFilter: (f) => f.query === null,
    })
  )

  await act(async () => {
    result.current.setFilters({ query: "cs101" })
  })
  expect(result.current.hasActiveFilters).toBe(true)

  await act(async () => {
    result.current.resetFilters()
  })

  expect(result.current.filters).toEqual({ query: null })
  expect(result.current.hasActiveFilters).toBe(false)
  expect(result.current.data).toEqual(initialData)
  expect(seenFilters).toEqual([{ query: "cs101" }, { query: null }])
})
