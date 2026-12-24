import { expect, test } from "vitest"
import { stripMarkdown } from "../../lib/markdown"

test("stripMarkdown removes Markdown syntax while keeping readable prose", () => {
  const md = `# Title\n\nThis is a paragraph with **bold** and *italic* and \`code\` and ~~strike~~.\n\n- Item 1\n- [x] Done\n1. First\n\n> A quote\n\n[Link](https://example.com) and ![alt](https://example.com/x.png)`
  const text = stripMarkdown(md)

  expect(text).toContain("Title")
  expect(text).toContain("bold")
  expect(text).toContain("italic")
  expect(text).toContain("code")
  expect(text).toContain("strike")
  expect(text).toContain("Item 1")
  expect(text).toContain("First")
  expect(text).toContain("A quote")
  expect(text).toContain("Link")
  expect(text).toContain("alt")
  expect(text).not.toMatch(/[#*`~>[\]()]/)
})

test("stripMarkdown strips GFM tables, fenced code, and HTML-like text", () => {
  const md = `| Name | Value |\n| --- | --- |\n| x | 1 |\n\n\`\`\`ts\nconst x = 10\n\`\`\``
  const text = stripMarkdown(md)

  expect(text).toContain("Name")
  expect(text).toContain("Value")
  expect(text).toContain("const x = 10")
  expect(text).not.toContain("---")
  expect(text).not.toContain("```")
  expect(text).not.toContain("|")
})

test("stripMarkdown converts inline and display math into readable text", () => {
  expect(stripMarkdown("Energy is $E = mc^2$ today.")).toBe(
    "Energy is E = mc^2 today."
  )
  expect(stripMarkdown("$$\\frac{a}{b} + \\sqrt{x}$$")).toBe(
    "(a)/(b) + sqrt(x)"
  )
  expect(stripMarkdown("Costs \\$5 and \\$10")).toBe("Costs $5 and $10")
})

test("stripMarkdown leaves plain text without Markdown knowledge unchanged", () => {
  expect(stripMarkdown("Just a normal question about sorting.")).toBe(
    "Just a normal question about sorting."
  )
  expect(stripMarkdown("")).toBe("")
  expect(stripMarkdown(null)).toBe("")
})
