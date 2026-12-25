"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@gibiverse/ui/components/dialog"
import { cn } from "@gibiverse/ui/lib/utils"
import {
  answerAttachmentFallbackAltText,
  getAttachmentAltText,
  getAttachmentCaption,
  questionAttachmentFallbackAltText,
  type AttachmentDisplayItem,
} from "@/lib/attachments"

export type AttachmentFallback =
  { kind: "question"; title: string } | { kind: "answer"; authorName: string }

export type AttachmentGalleryProps = {
  attachments: AttachmentDisplayItem[]
  fallback: AttachmentFallback
  testId?: string
}

function getFallbackAltText(
  fallback: AttachmentFallback,
  index: number
): string {
  return fallback.kind === "question"
    ? questionAttachmentFallbackAltText(index, fallback.title)
    : answerAttachmentFallbackAltText(index, fallback.authorName)
}

export function AttachmentGallery({
  attachments,
  fallback,
  testId = "attachment-gallery",
}: AttachmentGalleryProps) {
  const [lightboxIndex, setLightboxIndex] = React.useState<number | null>(null)

  const orderedAttachments = React.useMemo(
    () =>
      attachments
        .map((attachment, index) => ({ attachment, index }))
        .sort(
          (a, b) =>
            (a.attachment.sortOrder ?? a.index) -
            (b.attachment.sortOrder ?? b.index)
        )
        .map(({ attachment }) => attachment),
    [attachments]
  )

  React.useEffect(() => {
    if (lightboxIndex === null) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
      if (orderedAttachments.length <= 1) return

      event.preventDefault()
      event.stopPropagation()
      setLightboxIndex((current) => {
        if (current === null) return current
        if (event.key === "ArrowRight") {
          return Math.min(current + 1, orderedAttachments.length - 1)
        }
        return Math.max(current - 1, 0)
      })
    }

    document.addEventListener("keydown", handleKeyDown, true)
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true)
    }
  }, [lightboxIndex, orderedAttachments.length])

  if (orderedAttachments.length === 0) {
    return null
  }

  const activeIndex =
    lightboxIndex === null
      ? null
      : Math.min(lightboxIndex, orderedAttachments.length - 1)
  const activeAttachment =
    activeIndex === null ? null : orderedAttachments[activeIndex]
  const isSingle = orderedAttachments.length === 1

  function openLightbox(index: number) {
    setLightboxIndex(index)
  }

  function closeLightbox(open: boolean) {
    if (!open) {
      setLightboxIndex(null)
    }
  }

  const activeCaption = activeAttachment
    ? (getAttachmentCaption(activeAttachment) ??
      getFallbackAltText(fallback, activeIndex ?? 0))
    : null

  return (
    <div className="mt-6" data-testid={testId}>
      {isSingle ? (
        <SingleAttachment
          attachment={orderedAttachments[0]!}
          altText={getAttachmentAltText(
            orderedAttachments[0]!,
            getFallbackAltText(fallback, 0)
          )}
          caption={getAttachmentCaption(orderedAttachments[0]!)}
          onOpen={() => openLightbox(0)}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {orderedAttachments.map((attachment, index) => {
            const caption = getAttachmentCaption(attachment)
            const altText = getAttachmentAltText(
              attachment,
              getFallbackAltText(fallback, index)
            )
            return (
              <figure
                key={attachment.id}
                className="overflow-hidden rounded-lg border border-border bg-card"
                data-testid={`attachment-figure-${index}`}
              >
                <button
                  type="button"
                  onClick={() => openLightbox(index)}
                  className="block aspect-[4/3] w-full overflow-hidden bg-muted/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  aria-label={`Open image ${index + 1}: ${altText}`}
                  data-testid={`attachment-open-${index}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- presigned blobs must bypass next/image optimization */}
                  <img
                    src={attachment.url}
                    alt={altText}
                    loading="lazy"
                    decoding="async"
                    className="size-full object-cover transition-transform duration-200 hover:scale-[1.01]"
                    data-testid={`attachment-image-${index}`}
                  />
                </button>
                <figcaption className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
                  {caption ? (
                    caption
                  ) : (
                    <span className="italic">No alt text</span>
                  )}
                </figcaption>
              </figure>
            )
          })}
        </div>
      )}

      <Dialog open={activeAttachment !== null} onOpenChange={closeLightbox}>
        <DialogContent
          className="sm:max-w-4xl"
          data-testid="attachment-lightbox"
        >
          <DialogTitle className="sr-only">Attachment image viewer</DialogTitle>

          {activeAttachment && activeIndex !== null ? (
            <div className="flex flex-col gap-3">
              <div className="relative flex items-center justify-center overflow-hidden rounded-lg bg-muted/40">
                {/* eslint-disable-next-line @next/next/no-img-element -- presigned blobs must bypass next/image optimization */}
                <img
                  src={activeAttachment.url}
                  alt={getAttachmentAltText(
                    activeAttachment,
                    getFallbackAltText(fallback, activeIndex)
                  )}
                  loading="lazy"
                  decoding="async"
                  className="max-h-[70vh] w-full object-contain"
                  data-testid="lightbox-image"
                />

                {orderedAttachments.length > 1 ? (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      className="absolute top-1/2 left-2 -translate-y-1/2 shadow-sm"
                      onClick={() => setLightboxIndex(activeIndex - 1)}
                      disabled={activeIndex === 0}
                      aria-label="Previous image"
                      data-testid="lightbox-prev"
                    >
                      <ChevronLeft className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      className="absolute top-1/2 right-2 -translate-y-1/2 shadow-sm"
                      onClick={() => setLightboxIndex(activeIndex + 1)}
                      disabled={activeIndex === orderedAttachments.length - 1}
                      aria-label="Next image"
                      data-testid="lightbox-next"
                    >
                      <ChevronRight className="size-4" />
                    </Button>
                  </>
                ) : null}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <p
                    className={cn(
                      "text-sm text-foreground",
                      !getAttachmentCaption(activeAttachment) &&
                        "text-muted-foreground italic"
                    )}
                    data-testid="lightbox-caption"
                  >
                    {activeCaption}
                  </p>
                  <p className="text-xs font-medium text-muted-foreground">
                    {activeIndex + 1} / {orderedAttachments.length}
                  </p>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  nativeButton={false}
                  render={
                    <a
                      href={activeAttachment.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    />
                  }
                  data-testid="lightbox-open-original"
                >
                  Open original
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function SingleAttachment({
  attachment,
  altText,
  caption,
  onOpen,
}: {
  attachment: AttachmentDisplayItem
  altText: string
  caption: string | null
  onOpen: () => void
}) {
  return (
    <figure
      className="overflow-hidden rounded-xl border border-border bg-card"
      data-testid="attachment-figure-0"
    >
      <button
        type="button"
        onClick={onOpen}
        className="block w-full overflow-hidden bg-muted/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        aria-label={`Open image 1: ${altText}`}
        data-testid="attachment-open-0"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- presigned blobs must bypass next/image optimization */}
        <img
          src={attachment.url}
          alt={altText}
          loading="lazy"
          decoding="async"
          className="mx-auto max-h-[420px] w-full object-contain"
          data-testid="attachment-image-0"
        />
      </button>
      {caption ? (
        <figcaption className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  )
}
