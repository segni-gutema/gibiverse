import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, test } from "vitest"
import { MarkdownContent } from "../../components/markdown-content.js"
import {
  katexOptions,
  markdownSanitizeSchema,
} from "../../components/markdown-renderer-core.js"

describe("Server Component Markdown + LaTeX rendering", () => {
  test("renders Markdown, GFM, code, safe links, tables, and KaTeX math", () => {
    const html = renderToStaticMarkup(
      <MarkdownContent
        content={`# Heading

Paragraph with **bold**, *italic*, ~~strike~~, and \`inline\`.

> A quote

- Item one
- [x] Task done

1. First
2. Second

| Name | Value |
| --- | --- |
| x | 1 |

\`\`\`ts
const x = 10
\`\`\`

[Safe link](https://example.com) and inline $E = mc^2$ and display:

$$
\\frac{a}{b}
$$

Costs \\$5 and \\$10. Single ~tilde~ stays literal.

![Tracker](https://evil.example/pixel.png)`}
      />
    )

    expect(html).toContain("<h2")
    expect(html).toContain("Heading")
    expect(html).toContain("<strong")
    expect(html).toContain("<em")
    expect(html).toContain("<del")
    expect(html).toContain("<blockquote")
    expect(html).toContain("<ul")
    expect(html).toContain("<ol")
    expect(html).toContain("<table")
    expect(html).toContain("language-ts")
    expect(html).toContain('href="https://example.com"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('rel="noopener noreferrer"')
    expect(html).toContain("katex")
    expect(html).toContain("katex-display")
    expect(html).toContain("Costs $5 and $10.")
    expect(html).toContain("Single ~tilde~ stays literal.")
    expect(html).not.toContain("<img")
    expect(html).not.toContain("evil.example")
  })

  test("strips raw HTML, scripts, unsafe links, macros, and external images", () => {
    const html = renderToStaticMarkup(
      <MarkdownContent
        content={`Hello <script>alert("xss")</script>

<img src="https://evil.example/tracker.png" alt="tracker" />

<iframe src="https://evil.example"></iframe>

[unsafe](javascript:alert(1))

$\\href{javascript:alert(2)}{click}$

$\\htmlId{test}{x}$`}
      />
    )

    expect(html).not.toContain("<script")
    expect(html).not.toContain("<img")
    expect(html).not.toContain("<iframe")
    expect(html).not.toContain("evil.example")
    expect(html).not.toContain('href="javascript:')
    expect(html).not.toContain("onerror")
    expect(html).not.toMatch(/<a[\s>]/)
  })

  test("sanitization schema only extends default code.className and clobbers ids", () => {
    expect(markdownSanitizeSchema.clobberPrefix).toBe("user-content-")
    expect(markdownSanitizeSchema.attributes?.code).toEqual([
      ["className", /^language-./, "math-inline", "math-display"],
    ])
    expect(katexOptions).toEqual({
      trust: false,
      maxExpand: 1000,
      maxSize: 10,
      strict: "warn",
    })
  })
})
