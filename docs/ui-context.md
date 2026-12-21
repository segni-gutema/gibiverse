# UI Context

Never use raw hex values or ad-hoc CSS colors in components. Always use the semantic Tailwind tokens backed by `packages/ui/src/styles/globals.css`.

## Color Palette (Semantic Tokens)

| Token (`--*` / Tailwind) | Light (`:root`) | Dark (`.dark`) | Role |
| --- | --- | --- | --- |
| `--background` (`bg-background`) | `#ffffff` (`oklch(1 0 0)`) | `#0a0a0a` (`oklch(0.145 0 0)`) | Page canvas background |
| `--foreground` (`text-foreground`) | `#0a0a0a` (`oklch(0.145 0 0)`) | `#fafafa` (`oklch(0.985 0 0)`) | Primary body & heading text |
| `--card` (`bg-card`) | `#ffffff` (`oklch(1 0 0)`) | `#171717` (`oklch(0.205 0 0)`) | Card & container surfaces |
| `--card-foreground` (`text-card-foreground`) | `#0a0a0a` (`oklch(0.145 0 0)`) | `#fafafa` (`oklch(0.985 0 0)`) | Text inside cards |
| `--popover` (`bg-popover`) | `#ffffff` (`oklch(1 0 0)`) | `#171717` (`oklch(0.205 0 0)`) | Dialogs, popovers, and select menus |
| `--popover-foreground` (`text-popover-foreground`) | `#0a0a0a` (`oklch(0.145 0 0)`) | `#fafafa` (`oklch(0.985 0 0)`) | Text inside overlays |
| `--primary` (`bg-primary` / `text-primary`) | `#008236` (`oklch(0.527 0.154 150.069)`) | `#016630` (`oklch(0.448 0.119 151.328)`) | Primary brand green, CTAs, active states |
| `--primary-foreground` (`text-primary-foreground`) | `#f0fdf4` (`oklch(0.982 0.018 155.826)`) | `#f0fdf4` (`oklch(0.982 0.018 155.826)`) | Text/icons on `--primary` surfaces |
| `--secondary` (`bg-secondary`) | `#f4f4f5` (`oklch(0.967 0.001 286.375)`) | `#27272a` (`oklch(0.274 0.006 286.033)`) | Secondary buttons, subtle pills |
| `--secondary-foreground` (`text-secondary-foreground`) | `#18181b` (`oklch(0.21 0.006 285.885)`) | `#fafafa` (`oklch(0.985 0 0)`) | Text on `--secondary` surfaces |
| `--muted` (`bg-muted`) | `#f5f5f5` (`oklch(0.97 0 0)`) | `#262626` (`oklch(0.269 0 0)`) | Subdued backgrounds, disabled/hover fills |
| `--muted-foreground` (`text-muted-foreground`) | `#737373` (`oklch(0.556 0 0)`) | `#a1a1a1` (`oklch(0.708 0 0)`) | Metadata, captions, placeholders |
| `--accent` (`bg-accent`) | `#f5f5f5` (`oklch(0.97 0 0)`) | `#262626` (`oklch(0.269 0 0)`) | Interactive hover/selected menu items |
| `--accent-foreground` (`text-accent-foreground`) | `#171717` (`oklch(0.205 0 0)`) | `#fafafa` (`oklch(0.985 0 0)`) | Text on `--accent` surfaces |
| `--destructive` (`bg-destructive` / `text-destructive`) | `#e7000b` (`oklch(0.577 0.245 27.325)`) | `#ff6467` (`oklch(0.704 0.191 22.216)`) | Errors, validation failures, destructive actions |
| `--border` (`border-border`) | `#e5e5e5` (`oklch(0.922 0 0)`) | `rgba(255,255,255,0.10)` (`oklch(1 0 0 / 10%)`) | Default 1px borders and dividers |
| `--input` (`border-input`) | `#e5e5e5` (`oklch(0.922 0 0)`) | `rgba(255,255,255,0.15)` (`oklch(1 0 0 / 15%)`) | Form control borders |
| `--ring` (`ring-ring`) | `#a1a1a1` (`oklch(0.708 0 0)`) | `#737373` (`oklch(0.556 0 0)`) | Focus-visible outline rings |

### Accent / AI Color Variants

| Variant | Status | Notes |
| --- | --- | --- |
| AI / Agent accents | **None in v1** | Gibiverse has no AI features in v1. Do not add custom AI gradients, purple/cyan accent tokens, or shimmer states. |
| Brand accent (`--sidebar-primary`) | `#00a63e` (light) / `#00c950` (dark) | Defined in `globals.css` alongside `--sidebar-*` and `--chart-1..5` tokens; use standard `--primary` for all current UI. |

## Typography

| Role | Font Family | CSS Variable / Tailwind Class | Usage |
| --- | --- | --- | --- |
| Sans & Headings | `Inter` (`next/font/google`, `latin`) | `--font-sans` / `--font-heading` (`font-sans`) | Default UI copy, page titles, section headings, buttons, and labels |
| Monospace | `Geist_Mono` (`next/font/google`, `latin`) | `--font-mono` (`font-mono`) | Course codes, file metadata, code snippets, and technical identifiers |

## Border Radius Scale

Base `--radius` is `0.625rem` (`10px`).

| Token | Formula | Computed Value | Usage |
| --- | --- | --- | --- |
| `rounded-sm` (`--radius-sm`) | `calc(var(--radius) * 0.6)` | `0.375rem` (`6px`) | Small badges, compact toggles |
| `rounded-md` (`--radius-md`) | `calc(var(--radius) * 0.8)` | `0.5rem` (`8px`) | Inputs, buttons, dropdown items |
| `rounded-lg` (`--radius-lg`) | `var(--radius)` | `0.625rem` (`10px`) | Cards, toolbars, alert containers |
| `rounded-xl` (`--radius-xl`) | `calc(var(--radius) * 1.4)` | `0.875rem` (`14px`) | Dialogs, large feature panels |
| `rounded-2xl` (`--radius-2xl`) | `calc(var(--radius) * 1.8)` | `1.125rem` (`18px`) | Hero/featured callout surfaces |
| `rounded-3xl` (`--radius-3xl`) | `calc(var(--radius) * 2.2)` | `1.375rem` (`22px`) | Extra-large display containers |
| `rounded-4xl` (`--radius-4xl`) | `calc(var(--radius) * 2.6)` | `1.625rem` (`26px`) | Maximum scale token (rarely needed) |

## Component Library & Icon Conventions

| Concern | Standard | Rule |
| --- | --- | --- |
| Component System | `@gibiverse/ui` (`shadcn` `base-nova` + `@base-ui/react`) | Import primitives from `@gibiverse/ui/components/*` (`badge`, `button`, `dialog`, `input`, `label`, `popover`, `progress`, `select`, `textarea`, `theme-provider`, `toggle`, `toggle-group`). |
| Polymorphic Composition | Base UI `render` prop | Use `<Button render={<Link href="..." />} nativeButton={false}>`. **Never** use Radix `asChild` or import `@radix-ui/*`. |
| Class Merging | `cn(...)` from `@gibiverse/ui/lib/utils` | Always combine conditional Tailwind classes with `cn()`. |
| Theme Switching | `ThemeProvider` (`next-themes`) | Supports `light` (`:root`) and `dark` (`.dark`) via class strategy (`@custom-variant dark`). |
| Icon Library | `lucide-react` | Configured in `apps/web/components.json` (`"iconLibrary": "lucide"`). Do not mix in Heroicons, Tabler, or FontAwesome. |

## Layout Patterns

| Pattern | Implementation | Rules |
| --- | --- | --- |
| App Shell | Single-column flex layout (`apps/web/app/layout.tsx`) | Sticky/top `<Header />` + `<main className="flex-1">`. **No persistent sidebar** and no global footer. |
| Navbar (`Header`) | `apps/web/components/header.tsx` | Brand link (`/`), primary nav links (`/courses`, `/course-materials`, `/questions`, `/search`), theme toggle, and auth actions (`/sign-in`, `/sign-up`, or signed-in Student menu). |
| Sidebar Behavior | **None** | Do not add a persistent left/right app sidebar. Use top filter toolbars (`course-filter-toolbar.tsx`) on catalog pages instead. |
| Catalog Pages | `/courses`, `/course-materials`, `/questions`, `/search` | Centered container (`max-w-7xl`), page header + action button, two-tier inline filter toolbar (see [Academic Pickers & Attachments](#academic-pickers--attachments-v2)), and responsive card grid/list. |
| Detail Pages | `/courses/[id]`, `/course-materials/[id]`, `/questions/[id]` | Breadcrumb/course context header, main content or file previewer (`pdf`, `docx`, `image`, download fallback), and stacked discussion/answer cards. |
| Modals & Creation Flows | `Dialog` (`@gibiverse/ui/components/dialog`) & dedicated routes | Quick-create dialogs (`ask-question-dialog.tsx`) and dedicated routes (`/questions/ask`, `/course-materials/upload`) both use `University -> Course` pickers (`course-picker.tsx`). `/questions/ask` and answer composers use the shared `MarkdownComposer` with the chip-strip upload tray. |

## Academic Pickers & Attachments (v2)

Visual decisions locked by the throwaway prototype on branch `prototype/qa-pickers-and-attachments` (route `/prototype/qa-surfaces`, verified on desktop and mobile). Variant A won, with two review adjustments: **compact pickers** (`sm:w-64`, not full-width) and **Variant B's chip-strip upload tray** in the composer.

### Inline Academic Pickers

| Concern | Decision |
| --- | --- |
| Placement | Always visible above the results (never behind a popover or collapsed panel) on `/course-materials`, `/questions`, `/courses`, and `/search` result tabs. |
| Toolbar (two tiers) | Tier 1: wrapping row of outline pill `ToggleGroup`s (`size="sm"`, `spacing={2}`, active item `ACTIVE_TOGGLE_CLASSES` from `apps/web/lib/toggle-styles.ts`) for material type, sort, the `Unanswered` boolean pill, and `Reset`. Tier 2: `rounded-lg border border-border bg-muted/30 p-2.5` panel with a wrapping row (`flex flex-wrap items-end gap-2.5`) of compact labelled pickers (`w-full sm:w-64`). |
| Picker field | Label above the control (`text-xs font-semibold text-foreground/80` + `lucide-react` icon: `GraduationCap` for University, `BookOpen` for Course/Department). Combobox trigger uses compact density (`h-8`). |
| Which pickers | `University` + `Course` on `/course-materials`, `/questions`, and `/search` (`course-materials` / `questions` tabs); `University` + `Department` on `/courses` and `/search` (`courses` tab). |
| Cascade | `Course` and `Department` are disabled until a `University` is selected. Changing `University` clears the dependent picker; clearing `University` disables and clears it. |
| Data & states | Universities and departments filter client-side; courses are server-backed (`GET /api/courses?q=`, `200ms` debounce, `pageSize=20`). The listbox shows `Loading…`, an empty message, an inline error with Retry, and a `Showing first 20 matches — keep typing to narrow` footer when truncated. A pre-selected course hydrates its label. |
| Sort & toggles | Questions/materials: `Newest` / `Oldest`. Courses: `Code A–Z` / `Most Materials` / `Most Q&A`. Search defaults to `Relevance`. `Unanswered` is a standalone boolean pill, not a sort option. |

### Q&A Image Attachments

| Surface | Decision |
| --- | --- |
| Detail gallery | Below the Markdown body. 1 image: aspect-preserved frame (`object-contain`, `max-h-[420px]`). 2–4 images: 2-column grid (`grid gap-3 sm:grid-cols-2`) with `aspect-[4/3] object-cover` thumbnails. Plain `<img loading="lazy" decoding="async">` (not `next/image`). Caption strip below each image shows the alt text or italic `No alt text` (a single image's caption renders only when alt text exists). |
| Lightbox | `Dialog` (`@gibiverse/ui/components/dialog`, widened with `sm:max-w-*`) with overlaid side arrow buttons, `←`/`→` navigation (capture-phase `keydown` listener — Base UI stops bubble propagation), `n / total` counter, caption, and an `Open original` link. |
| Question card | `QuestionCard` shows a lightweight count pill (`ImageIcon` + count, `rounded-full bg-secondary text-secondary-foreground`) only when `attachmentCount > 0`; cards never render thumbnails. |
| Composer tray | Chip strip of `size-20` square thumbnails with a per-chip remove button and an `Add image` dashed tile (hidden at 4 images). Selecting a chip reveals a single `Input` for that image's alt text (optional, max 300 chars). Limits: max 4 images, max 5 MB each, PNG/JPEG/WebP; blank alt text falls back to `Attachment <n> for <question title>`. |
