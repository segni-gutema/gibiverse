function latexToPlain(expression: string): string {
  let text = expression.trim()

  // Unwrap common LaTeX wrappers until nested fractions/roots simplify.
  let previous = ""
  while (previous !== text) {
    previous = text
    text = text
      .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)")
      .replace(/\\sqrt\{([^{}]*)\}/g, "sqrt($1)")
      .replace(/\\text\{([^{}]*)\}/g, "$1")
  }

  return text
    .replace(/\\(?:left|right|displaystyle|textstyle|quad|qquad)/g, " ")
    .replace(/\\[,;:!]/g, " ")
    .replace(/\\([a-zA-Z]+)/g, "$1")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Strips Markdown and LaTeX math syntax into readable plain text for cards
 * and search snippets. Plain prose passes through unchanged.
 */
export function stripMarkdown(input: string | null | undefined): string {
  if (!input) return ""

  let text = input.replace(/\r\n?/g, "\n")

  // Protect escaped punctuation (including `\$`) from later stripping.
  const escaped: string[] = []
  text = text.replace(
    /\\([\\`*_{}[\]()#+\-.!|$~>])/g,
    (_match, char: string) => {
      const token = `\uE000${escaped.length}\uE001`
      escaped.push(char)
      return token
    }
  )

  // Fenced code blocks: keep the code text without fence syntax.
  text = text.replace(/```[^\n]*\n([\s\S]*?)```/g, "$1")
  text = text.replace(/~~~[^\n]*\n([\s\S]*?)~~~/g, "$1")

  // Display math ($$...$$) and inline math ($...$).
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_match, expression: string) => {
    return ` ${latexToPlain(expression)} `
  })
  text = text.replace(/\$([^$\n]+?)\$/g, (_match, expression: string) => {
    return ` ${latexToPlain(expression)} `
  })

  // Images, links, and reference-style links.
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
  text = text.replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")

  // Block-level markers.
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, "")
  text = text.replace(/^\s{0,3}>\s?/gm, "")
  text = text.replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, "")
  text = text.replace(/^\s*[-*+]\s+/gm, "")
  text = text.replace(/^\s*\d+[.)]\s+/gm, "")
  text = text.replace(/^\s*(?:[-*_]\s*){3,}$/gm, " ")

  // GFM tables: drop separator rows, turn cell pipes into spaces.
  text = text.replace(
    /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/gm,
    " "
  )
  text = text.replace(/\|/g, " ")

  // Inline formatting.
  text = text.replace(/`+([^`]*)`+/g, "$1")
  text = text.replace(/~~([^~]+)~~/g, "$1")
  text = text.replace(/\*\*([^*]+)\*\*/g, "$1")
  text = text.replace(/__([^_]+)__/g, "$1")
  text = text.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, "$1$2")
  text = text.replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, "$1$2")

  // Restore escaped punctuation.
  text = text.replace(/\uE000(\d+)\uE001/g, (_match, index: string) => {
    return escaped[Number(index)] ?? ""
  })

  return text
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, " ")
    .trim()
}
