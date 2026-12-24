"use client"

import { MarkdownRendererCore } from "./markdown-renderer-core"

/**
 * Lazily-loaded client preview used only inside `MarkdownComposer` when the
 * Preview tab is opened.
 */
export function MarkdownPreview({
  content,
  className,
}: {
  content: string
  className?: string
}) {
  return <MarkdownRendererCore content={content} className={className} />
}
