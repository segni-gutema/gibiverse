// PROTOTYPE ONLY — throwaway route.
// Three radically different compositions of the v2 inline academic pickers and
// Q&A attachment galleries, switchable via ?variant= (A/B/C) and ?surface=
// (questions | materials | courses | search | detail | ask).
//
// Why a throwaway route (sub-shape B) rather than mounting on the real pages:
// the v2 surfaces (inline comboboxes, attachment galleries, full-page ask form)
// do not exist on main yet, and the real catalog routes require the API/DB.
// The prototype still mounts inside the real app shell (real Header) with
// realistic mock data.

"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { cn } from "@gibiverse/ui/lib/utils"
import {
  PrototypeSwitcher,
  type PrototypeVariantOption,
} from "@/components/prototype-switcher"
import {
  FilterBarA,
  GalleryA,
  UploadTrayA,
  AttachmentBadgeA,
} from "./variant-a"
import {
  FilterBarB,
  GalleryB,
  UploadTrayB,
  AttachmentBadgeB,
} from "./variant-b"
import {
  FilterBarC,
  GalleryC,
  UploadTrayC,
  AttachmentBadgeC,
} from "./variant-c"
import {
  AskSurface,
  CoursesSurface,
  DetailSurface,
  MaterialsSurface,
  QuestionsSurface,
  SearchSurface,
  type SurfaceKey,
  type VariantKit,
} from "./surfaces"

const VARIANTS: PrototypeVariantOption[] = [
  { key: "A", name: "Two-tier toolbar · captioned grid" },
  { key: "B", name: "Inline band · bare grid" },
  { key: "C", name: "Split rail · overlay captions" },
]

const KITS: Record<string, VariantKit> = {
  A: {
    FilterBar: FilterBarA,
    Gallery: GalleryA,
    UploadTray: UploadTrayA,
    AttachmentBadge: AttachmentBadgeA,
    badgePlacement: "header",
  },
  B: {
    FilterBar: FilterBarB,
    Gallery: GalleryB,
    UploadTray: UploadTrayB,
    AttachmentBadge: AttachmentBadgeB,
    badgePlacement: "footer",
  },
  C: {
    FilterBar: FilterBarC,
    Gallery: GalleryC,
    UploadTray: UploadTrayC,
    AttachmentBadge: AttachmentBadgeC,
    badgePlacement: "title",
  },
}

const SURFACES: Array<{ key: SurfaceKey; label: string }> = [
  { key: "questions", label: "Questions" },
  { key: "materials", label: "Course Materials" },
  { key: "courses", label: "Courses" },
  { key: "search", label: "Search" },
  { key: "detail", label: "Question detail" },
  { key: "ask", label: "Ask a question" },
]

function QaSurfacesPrototype() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const rawVariant = searchParams.get("variant") ?? "A"
  const variant = VARIANTS.some((item) => item.key === rawVariant)
    ? rawVariant
    : "A"

  const rawSurface = searchParams.get("surface") ?? "questions"
  const surface: SurfaceKey = SURFACES.some((item) => item.key === rawSurface)
    ? (rawSurface as SurfaceKey)
    : "questions"

  const kit = KITS[variant]!

  const updateParam = React.useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString())
      if (!params.has("variant")) params.set("variant", variant)
      params.set(key, value)
      router.replace(`${pathname}?${params.toString()}`, { scroll: false })
    },
    [pathname, router, searchParams, variant]
  )

  return (
    <div data-testid="qa-surfaces-prototype" data-variant={variant}>
      {/* Prototype-only surface switcher (not part of the design being judged) */}
      <div className="border-b border-dashed border-border bg-muted/40">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-2 sm:px-6 lg:px-8">
          <span className="mr-1 font-mono text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            Prototype surface
          </span>
          {SURFACES.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => updateParam("surface", item.key)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                surface === item.key
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-muted-foreground hover:text-foreground"
              )}
              data-testid={`surface-tab-${item.key}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {surface === "questions" ? <QuestionsSurface kit={kit} /> : null}
      {surface === "materials" ? <MaterialsSurface kit={kit} /> : null}
      {surface === "courses" ? <CoursesSurface kit={kit} /> : null}
      {surface === "search" ? <SearchSurface kit={kit} /> : null}
      {surface === "detail" ? <DetailSurface kit={kit} /> : null}
      {surface === "ask" ? <AskSurface kit={kit} /> : null}

      <PrototypeSwitcher variants={VARIANTS} current={variant} />
    </div>
  )
}

export default function QaSurfacesPrototypePage() {
  return (
    <React.Suspense fallback={null}>
      <QaSurfacesPrototype />
    </React.Suspense>
  )
}
