import { MarkdownRendererCore } from "./markdown-renderer-core"

/**
 * Server Component Markdown + LaTeX renderer for read-only Question and
 * Answer bodies (`0 KB` reader-side Markdown JavaScript).
 */
export function MarkdownContent({
  content,
  className,
}: {
  content: string
  className?: string
}) {
  return <MarkdownRendererCore content={content} className={className} />
}
