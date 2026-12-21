"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { ChevronLeft, ChevronRight, Layers } from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"

export type PrototypeVariantOption = {
  key: string
  name: string
}

export function PrototypeSwitcher({
  variants,
  current,
}: {
  variants: PrototypeVariantOption[]
  current: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const currentIndex = Math.max(
    0,
    variants.findIndex((item) => item.key === current)
  )
  const activeVariant = variants[currentIndex] ?? variants[0]

  const stepVariant = React.useCallback(
    (delta: number) => {
      if (variants.length === 0) return
      const fallbackKey = activeVariant?.key ?? current
      const liveKey =
        typeof window !== "undefined"
          ? (new URLSearchParams(window.location.search).get("variant") ??
            fallbackKey)
          : fallbackKey
      const liveIndex = Math.max(
        0,
        variants.findIndex((item) => item.key === liveKey)
      )
      const normalized =
        (((liveIndex + delta) % variants.length) + variants.length) %
        variants.length
      const target = variants[normalized]
      if (!target) return
      const params = new URLSearchParams(
        typeof window !== "undefined"
          ? window.location.search
          : searchParams.toString()
      )
      params.set("variant", target.key)
      router.replace(`${pathname}?${params.toString()}`, { scroll: false })
    },
    [activeVariant?.key, current, pathname, router, searchParams, variants]
  )

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return
      }
      // A modal (e.g. the attachment lightbox) owns arrow-key navigation
      // while it is open.
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) {
        return
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault()
        stepVariant(-1)
      } else if (event.key === "ArrowRight") {
        event.preventDefault()
        stepVariant(1)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [stepVariant])

  if (process.env.NODE_ENV === "production" || !activeVariant) {
    return null
  }

  return (
    <div
      role="region"
      aria-label="Prototype variant switcher"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-border bg-foreground px-2 py-1.5 text-background shadow-xl"
      data-testid="prototype-switcher"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => stepVariant(-1)}
        aria-label="Previous variant"
        className="rounded-full text-background hover:bg-background/15 hover:text-background"
      >
        <ChevronLeft />
      </Button>

      <div className="flex items-center gap-2 px-2 text-xs font-medium whitespace-nowrap sm:text-sm">
        <Layers className="size-3.5 text-primary-foreground/80" />
        <span>
          <span className="font-mono font-semibold">{activeVariant.key}</span>{" "}
          <span className="opacity-85">({activeVariant.name})</span>
        </span>
        <span className="hidden font-mono text-[11px] opacity-60 sm:inline">
          ←/→
        </span>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => stepVariant(1)}
        aria-label="Next variant"
        className="rounded-full text-background hover:bg-background/15 hover:text-background"
      >
        <ChevronRight />
      </Button>
    </div>
  )
}
