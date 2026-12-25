"use client"

import * as React from "react"
import type { KeysetPage } from "@gibiverse/shared/types"

export type UseKeysetCatalogOptions<T, F> = {
  initialPage: KeysetPage<T>
  initialFilters: F
  defaultFilters: F
  fetcher: (
    filters: F,
    cursor: string | null,
    signal: AbortSignal
  ) => Promise<KeysetPage<T>>
  isDefaultFilter: (filters: F) => boolean
  toUrlSearchParams: (filters: F) => URLSearchParams
}

export type UseKeysetCatalogResult<T, F> = {
  items: T[]
  nextCursor: string | null
  hasMore: boolean
  isLoading: boolean
  isLoadingMore: boolean
  error: string | null
  loadMoreError: string | null
  filters: F
  setFilters: React.Dispatch<React.SetStateAction<F>>
  resetFilters: () => void
  loadMore: () => void
  hasActiveFilters: boolean
}

/**
 * Manages keyset-paginated catalog filtering and "Load more" state over
 * server-rendered initial data. Syncs filter/sort params via
 * `window.history.replaceState` without ever writing `?cursor=` into the URL.
 */
export function useKeysetCatalog<T extends { id: string }, F>({
  initialPage,
  initialFilters,
  defaultFilters,
  fetcher,
  isDefaultFilter,
  toUrlSearchParams,
}: UseKeysetCatalogOptions<T, F>): UseKeysetCatalogResult<T, F> {
  const [filters, setFilters] = React.useState<F>(initialFilters)
  const [items, setItems] = React.useState<T[]>(initialPage.items)
  const [nextCursor, setNextCursor] = React.useState<string | null>(
    initialPage.nextCursor
  )
  const [hasMore, setHasMore] = React.useState<boolean>(initialPage.hasMore)
  const [isLoading, setIsLoading] = React.useState(false)
  const [isLoadingMore, setIsLoadingMore] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [loadMoreError, setLoadMoreError] = React.useState<string | null>(null)

  const lastFetchedFiltersRef = React.useRef<F>(initialFilters)
  const defaultFiltersRef = React.useRef(defaultFilters)
  const fetcherRef = React.useRef(fetcher)
  const toUrlSearchParamsRef = React.useRef(toUrlSearchParams)
  const loadMoreControllerRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    fetcherRef.current = fetcher
    toUrlSearchParamsRef.current = toUrlSearchParams
  })

  React.useEffect(() => {
    // Compare by reference so React Strict Mode double-mounts skip refetching SSR data.
    if (filters === lastFetchedFiltersRef.current) {
      return
    }
    lastFetchedFiltersRef.current = filters

    // Cancel any in-flight "Load more" when filters change.
    loadMoreControllerRef.current?.abort()
    loadMoreControllerRef.current = null
    setIsLoadingMore(false)
    setLoadMoreError(null)

    // Keep shareable URL clean: sync filter/sort params without ?cursor=.
    if (typeof window !== "undefined") {
      const params = toUrlSearchParamsRef.current(filters)
      params.delete("cursor")
      const qs = params.toString()
      const nextUrl = qs
        ? `${window.location.pathname}?${qs}`
        : window.location.pathname
      window.history.replaceState(null, "", nextUrl)
    }

    const controller = new AbortController()
    setIsLoading(true)
    setError(null)

    fetcherRef
      .current(filters, null, controller.signal)
      .then((page) => {
        if (!controller.signal.aborted) {
          setItems(page.items)
          setNextCursor(page.nextCursor)
          setHasMore(page.hasMore)
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (err instanceof DOMException && err.name === "AbortError") return
        setError(
          err instanceof Error
            ? err.message
            : "Could not load results. Please try again."
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [filters])

  const loadMore = React.useCallback(() => {
    if (!hasMore || !nextCursor || isLoading || isLoadingMore) return

    const controller = new AbortController()
    loadMoreControllerRef.current = controller
    setIsLoadingMore(true)
    setLoadMoreError(null)

    fetcherRef
      .current(filters, nextCursor, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return
        setItems((prev) => {
          const seen = new Set(prev.map((item) => item.id))
          const appended = page.items.filter((item) => !seen.has(item.id))
          return [...prev, ...appended]
        })
        setNextCursor(page.nextCursor)
        setHasMore(page.hasMore)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (err instanceof DOMException && err.name === "AbortError") return
        setLoadMoreError(
          err instanceof Error
            ? err.message
            : "Could not load more results. Please try again."
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingMore(false)
          loadMoreControllerRef.current = null
        }
      })
  }, [filters, hasMore, isLoading, isLoadingMore, nextCursor])

  const resetFilters = React.useCallback(() => {
    setFilters(defaultFiltersRef.current)
  }, [])

  const hasActiveFilters = !isDefaultFilter(filters)

  return {
    items,
    nextCursor,
    hasMore,
    isLoading,
    isLoadingMore,
    error,
    loadMoreError,
    filters,
    setFilters,
    resetFilters,
    loadMore,
    hasActiveFilters,
  }
}
