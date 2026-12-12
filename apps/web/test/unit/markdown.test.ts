import { expect, test } from "vitest"
import { parseMarkdownToNodes } from "../../lib/markdown"

test("parseMarkdownToNodes parses headings, paragraphs, and lists", () => {
  const md = `# Title\n\nThis is a paragraph with **bold** and *italic* and \`code\`.\n\n- Item 1\n- Item 2`
  const nodes = parseMarkdownToNodes(md)

  expect(nodes[0]?.type).toBe("heading")
  if (nodes[0]?.type === "heading") {
    expect(nodes[0].level).toBe(1)
    expect(nodes[0].text).toBe("Title")
  }

  expect(nodes[1]?.type).toBe("paragraph")

  expect(nodes[2]?.type).toBe("list")
  if (nodes[2]?.type === "list") {
    expect(nodes[2].items).toHaveLength(2)
  }
})

test("parseMarkdownToNodes parses code blocks", () => {
  const md = "```ts\nconst x = 10\n```"
  const nodes = parseMarkdownToNodes(md)

  expect(nodes[0]?.type).toBe("code_block")
  if (nodes[0]?.type === "code_block") {
    expect(nodes[0].language).toBe("ts")
    expect(nodes[0].code).toBe("const x = 10")
  }
})
