import fs from "node:fs"
import path from "node:path"

const REPO_ROOT = process.cwd()

type Violation = {
  file: string
  line: number
  message: string
}

function collectMarkdownFiles(dir: string): string[] {
  const results: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectMarkdownFiles(fullPath))
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      results.push(fullPath)
    }
  }
  return results
}

function getDocsToCheck(): string[] {
  const topLevel = ["README.md", "AGENTS.md", "GLOSSARY.md"]
    .map((file) => path.join(REPO_ROOT, file))
    .filter((file) => fs.existsSync(file))
  const docsDir = path.join(REPO_ROOT, "docs")
  const nested = fs.existsSync(docsDir) ? collectMarkdownFiles(docsDir) : []
  return [...topLevel, ...nested]
}

function stripCodeFences(content: string): string[] {
  const lines = content.split("\n")
  let inFence = false
  return lines.map((line) => {
    if (line.trimStart().startsWith("```")) {
      inFence = !inFence
      return ""
    }
    return inFence ? "" : line
  })
}

function checkLinks(files: string[]): Violation[] {
  const violations: Violation[] = []
  const linkPattern = /\[[^\]]*\]\(([^)]+)\)/g

  for (const filePath of files) {
    const relFile = path.relative(REPO_ROOT, filePath)
    const lines = stripCodeFences(fs.readFileSync(filePath, "utf8"))

    lines.forEach((line, index) => {
      const lineNum = index + 1
      let match: RegExpExecArray | null
      while ((match = linkPattern.exec(line)) !== null) {
        const rawTarget = match[1]?.trim()
        if (!rawTarget) continue

        if (rawTarget.startsWith("file://")) {
          violations.push({
            file: relFile,
            line: lineNum,
            message: `Hardcoded local file link: ${rawTarget}`,
          })
          continue
        }

        if (
          rawTarget.startsWith("http://") ||
          rawTarget.startsWith("https://") ||
          rawTarget.startsWith("mailto:") ||
          rawTarget.startsWith("#")
        ) {
          continue
        }

        const targetWithoutAnchor = rawTarget.split("#")[0]?.split("?")[0]
        if (!targetWithoutAnchor) continue

        const resolved = path.resolve(
          path.dirname(filePath),
          targetWithoutAnchor
        )
        if (!fs.existsSync(resolved)) {
          violations.push({
            file: relFile,
            line: lineNum,
            message: `Broken relative link: ${rawTarget}`,
          })
        }
      }
    })
  }

  return violations
}

function listChildDirs(parent: string): string[] {
  const fullParent = path.join(REPO_ROOT, parent)
  if (!fs.existsSync(fullParent)) return []
  return fs
    .readdirSync(fullParent, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `${parent}/${entry.name}`)
    .sort()
}

function checkReadmeWorkspaces(): Violation[] {
  const readmePath = path.join(REPO_ROOT, "README.md")
  if (!fs.existsSync(readmePath)) return []

  const readme = fs.readFileSync(readmePath, "utf8")
  const workspaces = [...listChildDirs("apps"), ...listChildDirs("packages")]
  const violations: Violation[] = []

  for (const ws of workspaces) {
    if (!readme.includes(`\`${ws}\``)) {
      violations.push({
        file: "README.md",
        line: 1,
        message: `Workspace missing from README.md: ${ws}`,
      })
    }
  }

  return violations
}

function main(): void {
  const files = getDocsToCheck()
  const violations = [...checkLinks(files), ...checkReadmeWorkspaces()]

  if (violations.length > 0) {
    console.error(`Found ${violations.length} documentation issue(s):\n`)
    for (const v of violations) {
      console.error(`- ${v.file}:${v.line} — ${v.message}`)
    }
    process.exit(1)
  }

  console.log(`check-docs passed (${files.length} files checked).`)
}

main()
