# Markdown and LaTeX Math Rendering Security and Libraries for Next.js 16

Research findings for **Gibiverse** (`apps/web` on `next@16.4.6`, `react@19.3.1`, Tailwind CSS v4 in `packages/ui/src/styles/globals.css`, and `Question` / `Answer` Q&A views) evaluated against primary library, KaTeX, Tailwind CSS, and Next.js documentation and the current codebase.

---

## 1. Executive Summary & Recommendation

| Aspect | Recommendation | Rationale |
| --- | --- | --- |
| **Core Rendering Pipeline** | **`react-markdown` (v10.x) + `remark-gfm` (v4.x) + `remark-math` (v6.x) + `rehype-sanitize` (v6.x) + `rehype-katex` (v7.x) + `katex` (v0.16.x)** | Builds React elements directly from `hast` without `dangerouslySetInnerHTML` ([`react-markdown`](https://github.com/remarkjs/react-markdown)), supports React 19, runs purely in JS on both Next.js SSR and the browser with no `jsdom` dependency, and compiles math faster and lighter than MathJax. |
| **XSS Sanitization Architecture** | **Omit `rehype-raw`, keep `defaultUrlTransform`, run `rehype-sanitize` *before* `rehype-katex`, and harden KaTeX options** | Running `rehype-sanitize` before `rehype-katex` scrubs Markdown/GFM `hast` nodes against GitHub-style `defaultSchema` while preserving `math-inline` / `math-display` classes, without needing to allow arbitrary inline `style` attributes or broad SVG/MathML tags ([`remark-math`](https://github.com/remarkjs/remark-math), [KaTeX Security](https://katex.org/docs/security.html)). Harden KaTeX with `trust: false`, `maxExpand: 1000`, and an explicit `maxSize` (e.g., `10` em). |
| **Next.js 16 SSR & Bundle Strategy** | **Split read-only Q&A rendering to RSC (`0 KB` client JS) and lazy-load client preview (`next/dynamic`)** | Currently `QuestionDiscussion` (`"use client"`) imports `MarkdownRenderer`, which would ship `react-markdown` (~34.7 kB gz) + `remark-gfm` (~9.6 kB gz) + `katex` (~70–75 kB gz) (~115–130 kB gz total) to every reader. Rendering `Question` and initial `Answer` bodies on the server and code-splitting `AnswerComposer`'s Preview pane keeps initial read-only page JS near zero. |
| **KaTeX CSS & Fonts + Tailwind v4** | **Import `katex/dist/katex.min.css` once in `apps/web/app/layout.tsx`; style Markdown via `react-markdown` `components` prop** | Root-layout import ensures deterministic CSS ordering and automatic `.woff2` asset bundling in Next.js App Router ([Next.js CSS Docs](https://nextjs.org/docs/app/getting-started/css), [KaTeX Fonts](https://katex.org/docs/font.html)). Custom `components` mapping reuses semantic OKLCH tokens from `docs/ui-context.md` without installing `@tailwindcss/typography`. |
| **v1 Plain-Text & STEM Compatibility** | **Configure `remarkGfm({ singleTilde: false })`, choose delimiter policy (`singleDollarTextMath`), and strip syntax in catalog snippets** | `singleTilde: false` prevents `~5` / `~10` approximations from becoming strikethrough ([`remark-gfm`](https://github.com/remarkjs/remark-gfm)). Disabling `singleDollarTextMath` avoids `$50 ... $100` currency collisions completely, whereas keeping `singleDollarTextMath: true` for STEM `$x^2$` ergonomics requires escaping `\$` or guarding numeric `$` tokens ([`micromark-extension-math`](https://github.com/micromark/micromark-extension-math)). |

---

## 2. Codebase Grounding (Current State in `apps/web` and `packages/shared`)

Inspection of the Gibiverse repository establishes the exact integration constraints:

- **Framework & React versions (`pnpm-workspace.yaml`, `apps/web/package.json`):** `apps/web` runs `next@16.4.6`, `react@19.3.1`, and `react-dom@19.3.1`. `dompurify@^3.4.17` is already installed in `apps/web`, used exclusively inside the browser-only `DocxPreview` component (`apps/web/components/course-material-preview/docx-preview.tsx`). No Markdown parser, math engine, or `@tailwindcss/typography` plugin is currently installed.
- **Current hand-rolled parser (`apps/web/lib/markdown.ts`, `apps/web/components/markdown-renderer.tsx`):** `parseMarkdownToNodes` parses line-by-line into headings, paragraphs, fenced code blocks, blockquotes, and flat lists, while `MarkdownRenderer` (`"use client"`) splits inline text with a regex for `` `code` ``, `**bold**`, `*italic*`, and `[label](url)` (filtering URLs against `/^(https?:|\/|#|mailto:)/i`). It lacks GFM tables, strikethrough, autolinks, nested/task lists, footnotes, escaped delimiters, and LaTeX math.
- **Rendering call sites (`apps/web/app/questions/[id]/page.tsx`, `apps/web/components/question-discussion.tsx`, `apps/web/components/answer-composer.tsx`):**
  - `apps/web/app/questions/[id]/page.tsx` is a Server Component (`export const dynamic = "force-dynamic"`) that fetches the `Question` and renders `<QuestionDiscussion initialQuestion={question} />`.
  - `QuestionDiscussion` is marked `"use client"` (for `VoteControls`, `useSession`, accepted-answer toggles, and optimistic `Answer` insertion) and directly renders `<MarkdownRenderer content={question.body} />` and `<MarkdownRenderer content={ans.body} />`.
  - `AnswerComposer` is `"use client"` and renders `<MarkdownRenderer content={body} />` in its `Preview` tab.
- **Plain-text preview call sites (`apps/web/components/question-card.tsx`, `apps/web/app/courses/[id]/course-details-client.tsx`):** Both components render raw `{question.body}` / `{q.body}` inside `line-clamp-2` / `line-clamp-1` `<p>` elements without stripping Markdown or math delimiters.
- **Database & validation (`apps/api/src/db/schema/question.ts`, `packages/shared/src/validation/qa.ts`):** `question.body` and `answer.body` are PostgreSQL `text("body").notNull()` columns. `askQuestionSchema` and `postAnswerSchema` validate `z.string().trim().min(1)` with **no maximum character limit** today.
- **Styling (`packages/ui/src/styles/globals.css`, `apps/web/app/layout.tsx`, `docs/ui-context.md`):** Tailwind CSS v4 (`@import "tailwindcss";`) with `@custom-variant dark (&:is(.dark *));`, OKLCH CSS variables (`--foreground`, `--muted-foreground`, `--muted`, `--border`, `--primary`), and `Inter` (`--font-sans`) + `Geist_Mono` (`--font-mono`) loaded in `RootLayout`.

---

## 3. Library Evaluation & Alternatives Comparison

| Option | Rendering Model & XSS Safety | Next.js 16 SSR & React 19 | Client Footprint (if bundled) | Verdict for Gibiverse |
| --- | --- | --- | --- | --- |
| **`react-markdown` (v10) + `remark-gfm` + `remark-math` + `rehype-sanitize` + `rehype-katex` + `katex`** | Compiles Markdown AST (`mdast`) -> sanitized HTML AST (`hast`) -> React elements via `hast-util-to-jsx-runtime`. No `dangerouslySetInnerHTML`; raw HTML disabled by default ([`react-markdown`](https://github.com/remarkjs/react-markdown)). | Full React 19 support (`react-markdown` v9.0.2+ / v10.x). Pure JS synchronous `Markdown` component works in RSC and SSR with zero DOM globals. | `react-markdown` ~34.7 kB gz ([Bundlephobia](https://bundlephobia.com/package/react-markdown)), `remark-gfm` ~9.6 kB gz ([Bundlephobia](https://bundlephobia.com/package/remark-gfm)), `rehype-katex` <1 kB gz, `katex` JS ~70–75 kB gz, `katex.min.css` ~5–6 kB gz. | **Recommended.** Cleanest security model, RSC-compatible, fast KaTeX math rendering, idiomatic React element overrides for `@gibiverse/ui`. |
| **`marked` + `DOMPurify` + `katex`** | Produces raw HTML strings rendered via `dangerouslySetInnerHTML`. Relies on DOMPurify for post-hoc HTML sanitization. | `DOMPurify` requires a browser DOM or `jsdom` on the Node.js SSR server ([`cure53/DOMPurify`](https://github.com/cure53/DOMPurify)), adding server weight and potential SSR/client markup drift. | `marked` + `dompurify` + `katex` (plus `jsdom` on server if SSR'd). | **Not recommended.** Unnecessary `dangerouslySetInnerHTML` and `jsdom` SSR overhead when `react-markdown` avoids HTML string injection altogether. |
| **`react-markdown` + `rehype-mathjax` (`mathjax-full`)** | Same `unified` AST pipeline, substituting MathJax for KaTeX. | Runs in Node.js SSR (`0 KB` client JS when server-only), but `mathjax-full` has a substantially heavier dependency and memory footprint and slower rendering than KaTeX. | Much heavier than KaTeX if ever loaded in a client preview pane. | **Not recommended for v2.** Only needed if students require niche TeX packages/equation `\label`/`\eqref` auto-numbering unsupported by KaTeX ([KaTeX Supported Functions](https://katex.org/docs/supported.html)). |
| **`temml` (MathML-only TeX engine)** | Fork of KaTeX outputting native MathML instead of complex HTML/CSS positioning spans ([Temml](https://temml.org/)). | Pure JS SSR compatible. | Smaller JS+CSS core (~173 KB minified) ([`temml` on npm](https://www.npmjs.com/package/temml)). | **Watch for future, not v2 default.** Depends on native browser MathML engines (Chrome 109+, Firefox, Safari), has less uniform cross-platform typography without bundled fonts, and lacks an official `remarkjs` rehype plugin. |
| **`@mdx-js/mdx` / `next-mdx-remote`** | Compiles Markdown + JSX into executable JavaScript modules. | Native Next.js support, but **evaluates JS expressions**. | N/A | **Disallowed.** Unsafe for untrusted Student-authored `Question` and `Answer` bodies. |

---

## 4. XSS Sanitization & Security Controls (Markdown + GFM + KaTeX)

Rendering untrusted Student-authored `Question` and `Answer` bodies requires defense-in-depth across Markdown parsing, URL handling, AST sanitization, and KaTeX execution.

### 4.1 Pipeline Order: Why `rehype-sanitize` Must Run *Before* `rehype-katex`

In `unified` (`remarkjs/remark-math` v6 + `rehype-katex` v7), `remark-math` parses `$...$`, `$$...$$`, and ```` ```math ```` blocks into `mdast` math nodes, which `remark-rehype` converts into `<code class="language-math math-inline">` and `<pre><code class="language-math math-display">` elements ([`remark-math`](https://github.com/remarkjs/remark-math)). `rehype-katex` then transforms those `code` nodes into `hast` element trees containing KaTeX's visual HTML (`<span class="katex">` with inline positioning `style` attributes), accessibility MathML (`<math>`, `<semantics>`, `<mrow>`, `<mi>`, `<mo>`, `<mn>`, `<annotation>`), and SVG elements (`<svg>`, `<path>`).

- **Do NOT run `rehype-sanitize` with `defaultSchema` *after* `rehype-katex`:** `defaultSchema` strips unknown `className`s, inline `style` attributes, `<math>`/`<semantics>` MathML tags, and `<svg>` elements, destroying KaTeX output ([`remark-math` README](https://github.com/remarkjs/remark-math), [KaTeX Security](https://katex.org/docs/security.html)). Conversely, relaxing `rehype-sanitize` to permit arbitrary `style` attributes and broad SVG/MathML tags weakens protection against CSS injection and mutation XSS.
- **DO run `rehype-sanitize` *before* `rehype-katex` (the official `remark-math` pattern):** Allow only the math marker classes on `code` (plus `span`/`div` if any custom wrapper emits them) while scrubbing everything else against `defaultSchema` ([`remark-math` README](https://github.com/remarkjs/remark-math), [`rehype-sanitize`](https://github.com/rehypejs/rehype-sanitize)):

```ts
import rehypeSanitize, { defaultSchema } from "rehype-sanitize"
import rehypeKatex from "rehype-katex"

const sanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [
      ...(defaultSchema.attributes?.code ?? []),
      ["className", /^language-./, "math-inline", "math-display"],
    ],
  },
}

// rehypePlugins order inside <Markdown>:
// [
//   [rehypeSanitize, sanitizeSchema],
//   [rehypeKatex, katexOptions],
// ]
```

### 4.2 Raw HTML, URLs, GFM Task Lists, and DOM Clobbering

1. **Raw HTML disabled (`rehype-raw` omitted):** By default, `react-markdown` sets `allowDangerousHtml: false` and ignores/drops raw HTML nodes (`<script>`, `<img onerror=...>`, `<iframe>`, `<svg>`) without executing them ([`react-markdown`](https://github.com/remarkjs/react-markdown)). Never add `rehype-raw` to the Q&A renderer.
2. **URL scheme filtering (`defaultUrlTransform`):** `react-markdown` automatically sanitizes `href` and `src` values via `defaultUrlTransform`, allowing `http:`, `https:`, `mailto:`, `irc:`, `ircs:`, `xmpp:`, and relative paths while stripping `javascript:`, `vbscript:`, and unsafe `data:` URIs ([`react-markdown`](https://github.com/remarkjs/react-markdown)). Note that `react-markdown` allows external `![alt](https://...)` images by default; if v2 restricts Q&A images to Gibiverse-hosted attachments (map #130), either disallow `img` via `disallowedElements={["img"]}` or validate `src` inside `urlTransform` against allowed storage origins.
3. **GFM Task Lists (`<input>`):** `remark-gfm` task lists (`- [ ]`, `- [x]`) emit checkbox `<input>` elements. `hast-util-sanitize`'s `defaultSchema` restricts `<input>` to `type="checkbox"` and enforces `required: { input: { disabled: true, type: "checkbox" } }`, preventing Students from injecting interactive text/password/hidden form inputs ([`hast-util-sanitize`](https://github.com/syntax-tree/hast-util-sanitize)).
4. **DOM Clobbering (`clobberPrefix`):** GFM footnotes (`[^1]`) generate `id` and `href` attributes. `remark-rehype` and `defaultSchema` default to `clobberPrefix: "user-content-"` on `id` and `name` attributes so Student content cannot clobber `window` or `document` globals ([`hast-util-sanitize`](https://github.com/syntax-tree/hast-util-sanitize)). Keep `clobberPrefix: "user-content-"` intact.

### 4.3 Hardening KaTeX Options (`rehype-katex`)

Because `rehype-katex` runs *after* `rehype-sanitize`, KaTeX itself must be locked down against untrusted LaTeX input per [KaTeX Security](https://katex.org/docs/security.html) and [KaTeX Options](https://katex.org/docs/options.html):

| Option | Recommended Value | Default | Security / Reliability Purpose |
| --- | --- | --- | --- |
| `trust` | **`false`** | `false` | Disables `\url`, `\href`, `\includegraphics`, `\htmlClass`, `\htmlStyle`, `\htmlId`, and `\htmlData`, blocking arbitrary links, external asset tracking, and custom HTML attribute injection. |
| `maxExpand` | **`1000`** | `1000` | Caps recursive macro expansion (e.g., `\def\a{\a}\a`) to prevent CPU/memory DoS. |
| `maxSize` | **`10`** (em) | `Infinity` | **Critical override:** KaTeX defaults to `Infinity`, allowing `\rule{500em}{500em}` visual layout/redressing DoS inside Q&A cards. Capping at `10` (or similar bound) prevents layout blowout. |
| `strict` | **`"warn"`** (or `"ignore"` in prod) | `"warn"` | Avoids throwing hard errors on minor non-standard LaTeX while logging/tolerating benign Unicode in math mode. |
| `output` | **`"htmlAndMathml"`** | `"htmlAndMathml"` | Emits visual HTML (`aria-hidden="true"`) alongside semantic MathML for screen-reader accessibility. |
| `throwOnError` | *(managed by `rehype-katex`)* | `false` in `rehype-katex` | `rehype-katex` types omit `throwOnError` (`Omit<KatexOptions, "displayMode" \| "throwOnError">`) and catch `ParseError` safely into styled error spans rather than crashing the page or interpolating unescaped LaTeX into HTML strings ([`rehype-katex`](https://github.com/remarkjs/remark-math/tree/main/packages/rehype-katex), [KaTeX Security](https://katex.org/docs/security.html)). |

**Validation defense-in-depth:** `askQuestionSchema` and `postAnswerSchema` (`packages/shared/src/validation/qa.ts`) currently have no `.max(...)` length bound. Adding a sensible body length cap (e.g., `20_000`–`50_000` chars) prevents multi-megabyte AST/KaTeX parsing payloads from degrading SSR latency.

---

## 5. Next.js 16 App Router SSR, CSS/Fonts, Tailwind v4, and Bundle Impact

### 5.1 SSR & Hydration Compatibility

- **No `ssr: false` required:** `react-markdown`, `remark-gfm`, `remark-math`, `rehype-sanitize`, `rehype-katex`, and `katex` (`katex.renderToString` / `hast` transformation) are pure JavaScript with no `window` or `document` access ([KaTeX Node.js Docs](https://katex.org/docs/node.html)). Server-rendered output hydrates identically in React 19 without mismatches.
- **Standards mode requirement:** KaTeX requires an HTML5 `<!DOCTYPE html>` (not quirks mode) for accurate fraction and delimiter layout ([KaTeX Common Issues](https://katex.org/docs/issues.html)), which Next.js App Router emits automatically.

### 5.2 Client Bundle Analysis & Recommended RSC Split

Right now, `apps/web/components/question-discussion.tsx` has `"use client"` at line 1 and imports `MarkdownRenderer` directly. If `react-markdown` + plugins + `katex` are imported inside a `"use client"` module graph, Next.js bundles the entire parser and KaTeX engine into client JavaScript ([Next.js Client Boundaries](https://nextjs.org/docs/app/getting-started/server-and-client-components)):

- `react-markdown`: ~**34.7 kB** minified + gzipped (~115.7 kB minified) ([Bundlephobia](https://bundlephobia.com/package/react-markdown))
- `remark-gfm`: ~**9.6 kB** minified + gzipped (~29.7 kB minified) ([Bundlephobia](https://bundlephobia.com/package/remark-gfm))
- `katex` JS engine: ~**70–75 kB** minified + gzipped (~275–280 kB minified)
- `remark-math` + `rehype-katex` + `rehype-sanitize`: ~5–15 kB gz combined (mostly shared `unist`/`hast` utilities)
- **Total if bundled in client:** ~**115–130 kB gzipped** of JS.

**Recommended App Router boundary optimization for `apps/web`:**

1. **Read-only Q&A views (`0 KB` client JS):** Render `Question.body` and initial `Answer.body` via a **Server Component** `MarkdownRenderer` inside `apps/web/app/questions/[id]/page.tsx` (passing pre-rendered React nodes as props/slots into `QuestionDiscussion`), so unauthenticated or read-only Students pay **0 KB** of Markdown/KaTeX JavaScript.
2. **Interactive Preview & Optimistic `Answer` (`next/dynamic`):** Code-split a separate client `MarkdownPreview` wrapper (used by `AnswerComposer`'s Preview tab and any client-inserted `Answer` before `router.refresh()`) using `next/dynamic` so the ~115–130 kB chunk only downloads when a signed-in Student clicks Preview or submits an `Answer`. (Alternatively, calling `router.refresh()` on `Answer` submit lets `QuestionDiscussion` receive server-rendered `Answer` nodes, limiting client bundling exclusively to the lazy-loaded `AnswerComposer` Preview tab.)

### 5.3 KaTeX Stylesheet & Font Loading in Next.js 16

- **Stylesheet import:** Import `katex/dist/katex.min.css` (~25–27 KB minified / ~5–6 kB gzipped) **once** in `apps/web/app/layout.tsx` rather than inside leaf components, following Next.js App Router guidance for `node_modules` CSS to guarantee deterministic stylesheet ordering ([Next.js CSS Docs](https://nextjs.org/docs/app/getting-started/css)).
- **WOFF2 font bundling:** `katex.min.css` references fonts in `katex/dist/fonts/`. Next.js bundles these static assets automatically, and modern browsers only download `.woff2` files (~6–32 KB per file; ~350–400 KB total across all KaTeX font families) asynchronously when equations using those glyphs appear on screen ([KaTeX Font Docs](https://katex.org/docs/font.html)).

### 5.4 Tailwind CSS v4 (`@gibiverse/ui`) Integration & Dark Mode

- **`@tailwindcss/typography` vs. custom `components` map:** Tailwind v4 supports `@plugin "@tailwindcss/typography";` in `packages/ui/src/styles/globals.css` ([Tailwind Typography](https://github.com/tailwindlabs/tailwindcss-typography)), **but** adding `prose` introduces neutral gray color palettes that must be overridden to match Gibiverse's OKLCH semantic tokens (`--foreground`, `--muted-foreground`, `--muted`, `--border`, `--primary`) and `Inter` / `Geist_Mono` typography in `docs/ui-context.md`. Mapping `h1`–`h6`, `p`, `a`, `code`, `pre`, `blockquote`, `ul`, `ol`, `table`, `th`, `td`, and `hr` directly via `react-markdown`'s `components` prop gives full token fidelity with zero extra CSS plugin.
- **Tailwind Preflight vs. KaTeX fraction bars:** Tailwind's Preflight resets `border-width: 0; border-style: solid` and a default `border-color` on `*` in `@layer base`. KaTeX v0.12.0+ protects `.frac-line`, `\boxed`, and `\hline` via `.katex { border-color: currentColor; }` ([KaTeX #2266](https://github.com/KaTeX/KaTeX/issues/2266)), and unlayered `katex.min.css` outranks `@layer base` in CSS Cascade Layers. Because `.katex` inherits `currentColor`, math automatically switches between light (`--foreground`) and `.dark` mode.
- **Overflow guardrails:** Wrap display math (`.katex-display`) and GFM `<table>` elements in horizontal scroll containers (`overflow-x-auto max-w-full`) so long derivations or wide tables do not overflow mobile Q&A cards.

---

## 6. Backward Compatibility for Existing Plain-Text v1 `Question` & `Answer` Bodies

Replacing `apps/web/lib/markdown.ts` with CommonMark + GFM + math introduces subtle parsing differences for existing v1 `Question` and `Answer` rows and plain-text authoring habits:

### 6.1 Currency `$` vs. `$...$` Inline Math (`singleDollarTextMath`)

`remark-math` (`micromark-extension-math`) enables `singleDollarTextMath: true` by default and supports only `$...$`, `$$...$$`, and ```` ```math ```` blocks—it does **not** natively support `\( ... \)` / `\[ ... \]` LaTeX delimiters or Pandoc's whitespace heuristic ([`remark-math`](https://github.com/remarkjs/remark-math), [`micromark-extension-math`](https://github.com/micromark/micromark-extension-math)).

- **How currency breaks under `singleDollarTextMath: true`:** A single `$` in a paragraph (e.g., `"The textbook costs $50"`) stays literal, **but** two dollar amounts in the same paragraph (e.g., `"The lab fee rose from $50 to $100"`) parse `"50 to "` as an inline math expression, stripping the `$` signs and italicizing the prose in KaTeX font.
- **Options for Gibiverse:**
  1. **`singleDollarTextMath: true` (Recommended for STEM Q&A, with v1 audit + composer guidance):** Matches GitHub, Jupyter, and StackExchange math conventions that CS/Math/Physics Students expect (`$O(n \log n)$`, `$E = mc^2$`). Since Gibiverse v1 is pre-public-launch (map #130), existing `Question` / `Answer` rows can be audited for paired `$` signs (or escaped `\$` during migration), and `AnswerComposer` / `AskQuestionDialog` can surface a brief hint (`Use \$ for currency; $...$ or $$...$$ for math`). If needed later, a lightweight remark pre-pass or custom micromark rule can treat `$<digit>` as literal currency unless explicitly intended.
  2. **`singleDollarTextMath: false` (Zero currency collision):** Requires `$$...$$` even for inline math (e.g., `$$x^2$$`) and ```` ```math ```` for blocks. Eliminates `$50 ... $100` false positives entirely, at the cost of breaking standard `$x^2$` muscle memory for STEM Students.

### 6.2 Other v1 Plain-Text & Academic Formatting Edge Cases

| Edge Case | Behavior & Recommended Configuration |
| --- | --- |
| **Tilde approximations (`~5`, `~100 ms`)** | `remark-gfm` enables `singleTilde: true` by default, turning `"~5 min and ~10 pages"` into strikethrough. Pass **`remarkGfm({ singleTilde: false })`** so only `~~text~~` renders strikethrough ([`remark-gfm`](https://github.com/remarkjs/remark-gfm)). |
| **Single newlines (`\n`)** | v1 `parseMarkdownToNodes` joined consecutive non-blank lines in a paragraph with `" "` (CommonMark soft break), which matches `react-markdown` without `remark-breaks`. Avoid adding `remark-breaks` unless product explicitly wants Enter-key `<br>` wrapping. |
| **Bare URLs & raw `<angle>` text** | `remark-gfm` auto-links bare `https://...` URLs (useful upgrade over v1). Unescaped `<T>` (e.g., TypeScript/Java generics `List<String>` outside backticks) was treated as literal text in v1; without `rehype-raw`, `react-markdown` omits unknown HTML tags (`allowDangerousHtml: false`), so `List<String>` outside backticks would drop `<String>`! **Important v1 compatibility catch:** if Students write unescaped `<T>` or `<tag>` in plain text, note that CommonMark parses `<String>` as an HTML tag and drops it unless `remark-rehype` stringifies HTML nodes as text or Students wrap code in backticks. Verify/decide whether to convert non-tag text or rely on inline code hints. |
| **Catalog & Course page snippets** | `QuestionCard` (`apps/web/components/question-card.tsx`) and `course-details-client.tsx` currently render `{question.body}` raw in `line-clamp-2` / `line-clamp-1`. Strip Markdown/math syntax into plain text for card excerpts (e.g., `mdast-util-to-string` or a small pure helper in `presentation.ts`) so cards do not display raw `# Heading`, `**bold**`, or `$$...$$` markers. |

---

## 7. Primary Sources

- `react-markdown` (security model, `defaultUrlTransform`, `rehype-raw`, React 19 support, `Markdown` / `MarkdownAsync`): https://github.com/remarkjs/react-markdown
- `remark-math` & `rehype-katex` (`math-inline` / `math-display`, `rehype-sanitize` ordering, `rehype-katex` options): https://github.com/remarkjs/remark-math and https://github.com/remarkjs/remark-math/tree/main/packages/rehype-katex
- `micromark-extension-math` (`singleDollarTextMath` option & currency conflict): https://github.com/micromark/micromark-extension-math
- `remark-gfm` (`singleTilde`, tables, task lists, footnotes, autolink literals): https://github.com/remarkjs/remark-gfm
- `rehype-sanitize` & `hast-util-sanitize` (`defaultSchema`, `clobberPrefix`, `<input>` checkbox constraints): https://github.com/rehypejs/rehype-sanitize and https://github.com/syntax-tree/hast-util-sanitize
- KaTeX Security (`trust`, `maxExpand`, `maxSize`, error-message escaping, HTML/SVG/MathML sanitizer warning): https://katex.org/docs/security.html
- KaTeX Options (`strict`, `output`, `errorColor`, `maxSize`, `maxExpand`, `trust`): https://katex.org/docs/options.html
- KaTeX Fonts, Node.js SSR, Browser & Common Issues (`.woff2` lazy loading, standards mode, Tailwind `border-color: currentColor`): https://katex.org/docs/font.html, https://katex.org/docs/node.html, https://katex.org/docs/issues.html, and https://github.com/KaTeX/KaTeX/issues/2266
- Next.js App Router CSS & Server/Client Components: https://nextjs.org/docs/app/getting-started/css and https://nextjs.org/docs/app/getting-started/server-and-client-components
- Tailwind CSS v4 Typography plugin (`@plugin "@tailwindcss/typography"`): https://github.com/tailwindlabs/tailwindcss-typography
- Package bundle sizes: https://bundlephobia.com/package/react-markdown and https://bundlephobia.com/package/remark-gfm
- Alternatives evaluated: https://github.com/cure53/DOMPurify, https://temml.org/, and https://www.npmjs.com/package/temml
