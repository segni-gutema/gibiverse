import * as React from "react"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"
import remarkMath from "remark-math"
import rehypeKatex from "rehype-katex"
import rehypeSanitize, { defaultSchema } from "rehype-sanitize"
import { cn } from "@gibiverse/ui/lib/utils"

/**
 * Sanitization schema extending `defaultSchema` only on `code.className` so
 * language labels and remark-math's math classes survive sanitization.
 */
export const markdownSanitizeSchema = {
  ...defaultSchema,
  clobberPrefix: "user-content-",
  attributes: {
    ...defaultSchema.attributes,
    code: [["className", /^language-./, "math-inline", "math-display"]],
  },
}

export const katexOptions = {
  trust: false,
  maxExpand: 1000,
  maxSize: 10,
  strict: "warn" as const,
}

const markdownComponents: Components = {
  h1: ({ children }) => (
    <h2 className="mt-5 mb-2 text-xl font-semibold tracking-tight text-foreground">
      {children}
    </h2>
  ),
  h2: ({ children }) => (
    <h3 className="mt-5 mb-2 text-lg font-semibold tracking-tight text-foreground">
      {children}
    </h3>
  ),
  h3: ({ children }) => (
    <h4 className="mt-4 mb-2 text-base font-semibold text-foreground">
      {children}
    </h4>
  ),
  h4: ({ children }) => (
    <h5 className="mt-4 mb-1.5 text-sm font-semibold text-foreground">
      {children}
    </h5>
  ),
  h5: ({ children }) => (
    <h6 className="mt-3 mb-1.5 text-sm font-semibold text-foreground">
      {children}
    </h6>
  ),
  h6: ({ children }) => (
    <h6 className="mt-3 mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
      {children}
    </h6>
  ),
  p: ({ children }) => (
    <p className="leading-relaxed text-foreground/90">{children}</p>
  ),
  a: ({ href, children }) => {
    if (!href) return <span>{children}</span>
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-primary underline underline-offset-4 hover:opacity-80"
      >
        {children}
      </a>
    )
  },
  strong: ({ children }) => (
    <strong className="font-semibold text-foreground">{children}</strong>
  ),
  em: ({ children }) => <em className="italic">{children}</em>,
  del: ({ children }) => (
    <del className="text-muted-foreground line-through">{children}</del>
  ),
  blockquote: ({ children }) => (
    <blockquote className="border-l-4 border-primary/40 pl-4 text-muted-foreground italic">
      {children}
    </blockquote>
  ),
  ul: ({ children, className }) => (
    <ul
      className={cn(
        "space-y-1 pl-5 text-foreground/90",
        className?.includes("contains-task-list")
          ? "list-none pl-0"
          : "list-disc",
        className
      )}
    >
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="list-decimal space-y-1 pl-5 text-foreground/90">
      {children}
    </ol>
  ),
  li: ({ children, className }) => (
    <li className={cn("leading-relaxed", className)}>{children}</li>
  ),
  input: (props) => {
    if (props.type !== "checkbox") return null
    return (
      <input
        type="checkbox"
        checked={Boolean(props.checked)}
        disabled
        readOnly
        aria-label="Task list item"
        className="mr-1.5 accent-primary"
      />
    )
  },
  pre: ({ children }) => (
    <pre className="overflow-x-auto rounded-lg border border-border bg-muted/60 p-3 font-mono text-xs text-foreground sm:text-sm [&>code]:bg-transparent [&>code]:p-0">
      {children}
    </pre>
  ),
  code: ({ children, className }) => {
    const isBlock =
      Boolean(className?.includes("language-")) ||
      className?.includes("math-") === true
    if (isBlock) {
      return <code className={cn("font-mono", className)}>{children}</code>
    }
    return (
      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.9em] text-foreground">
        {children}
      </code>
    )
  },
  table: ({ children }) => (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-left text-sm">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="border-b border-border bg-muted/50">{children}</thead>
  ),
  tbody: ({ children }) => (
    <tbody className="divide-y divide-border">{children}</tbody>
  ),
  tr: ({ children }) => <tr>{children}</tr>,
  th: ({ children }) => (
    <th className="px-3 py-2 text-xs font-semibold text-foreground">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="px-3 py-2 align-top text-foreground/90">{children}</td>
  ),
  hr: () => <hr className="border-border" />,
}

const remarkPlugins: React.ComponentProps<
  typeof ReactMarkdown
>["remarkPlugins"] = [[remarkGfm, { singleTilde: false }], remarkMath]

const rehypePlugins: React.ComponentProps<
  typeof ReactMarkdown
>["rehypePlugins"] = [
  [rehypeSanitize, markdownSanitizeSchema],
  [rehypeKatex, katexOptions],
]

export function MarkdownRendererCore({
  content,
  className,
}: {
  content: string
  className?: string
}) {
  if (!content.trim()) return null

  return (
    <div
      className={cn(
        "markdown-body space-y-3 text-sm leading-relaxed text-foreground",
        className
      )}
    >
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        disallowedElements={["img"]}
        components={markdownComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
