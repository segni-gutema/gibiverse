# Course Material formats, magic-byte validation, and preview security

Date: 2026-12-21
Status: Accepted

## Context

v1 accepted `.pdf`, `.docx`, `.pptx`, and images as **Course Material**s and streamed previews through the API. v2 restricts images to Q&A **Attachment**s (ADR 0016), moves uploads to direct presigned `PUT` where the API never streams bytes (ADR 0012), and must preview untrusted student documents safely on the zero-payment stack. Locked in [Decide Course Material supported file formats, validation, and preview rules](https://github.com/segni-gutema/gibiverse/issues/144).

## Decision

- **Format allowlist:** Restrict Course Material uploads to **`.pdf`, `.docx`, and `.pptx`** only, dropping `.png`, `.jpg`, `.jpeg`, and `.webp`. Keep uniform `MAX_FILE_SIZE_MB = 50`. Define scoped constants in `@gibiverse/shared` (`COURSE_MATERIAL_ALLOWED_EXTENSIONS`, `COURSE_MATERIAL_MIME_BY_EXT`, separate from Attachment constants) and derive the upload wizard's `accept` attribute from them.
- **Strict extension-to-MIME pairing:** Tighten `validateFile` to require a valid extension **and** a matching MIME type (replacing the `!isAllowedExt && !isAllowedMime` check). Accept empty `""` or `application/octet-stream` only when the extension is allowlisted, normalizing to the canonical MIME type on `upload-intent`.
- **Remove legacy image Course Materials:** On v2 rollout, delete existing v1 image Course Material rows and their stored objects, remove `ImagePreview`, and narrow `CourseMaterialPreviewType` to `"pdf" | "docx" | "download-only"` (unexpected rows fall back to download-only). Update E2E fixtures that upload `.png` Course Materials to `.pdf`.
- **Magic-byte validation after presigned `PUT`:** Extend `StorageProvider` with `readRange(key, start, end)` (S3/B2 ranged GET; slice read on `LocalStorage`). During `POST /api/course-materials` confirm, after verifying `uploadToken` and `storage.head(pendingKey)` exact `fileSize` but before promoting from `pending/`, read the first 16 bytes:
  - `.pdf` must start with `%PDF-` (`25 50 44 46 2D`).
  - `.docx` and `.pptx` must start with ZIP local file header `PK\x03\x04` (`50 4B 03 04`).
  - On mismatch, delete the `pending/` object and return `400`. Do **not** deep-scan ZIP/macro contents (`word/document.xml`, `ppt/presentation.xml`, `vbaProject.bin`) in v2: browsers do not execute Office macros and malformed `.docx`/`.pptx` fall back to download.
- **No server-side conversion:** Rule out server-side PDF conversion on the Railway Free stack; keep `.pptx` download-only with clear copy and the hint _"Tip: export slides as PDF for instant inline preview"_.
- **Preview UX:** `.pdf` (`react-pdf` / `pdfjs-dist`) adds zoom controls (`-`/`+`/fit-width), editable page-number jump, Previous/Next buttons plus Left/Right arrow keys (ignored while typing in an input), mobile horizontal scroll when zoomed, and retry plus Download fallback on error. `.docx` (`mammoth` + `DOMPurify`) keeps client-side rendering with a **10 MB** auto-preview guard (larger files show a Download fallback with an explicit _"Preview anyway"_ button), `AbortController` cleanup, and Download fallback on conversion failure. On a `403`/load error from an expired 15-minute `preview-url`, re-fetch a fresh URL **once** automatically before showing error + Download fallback.
- **Preview security hardening:** Bundle the PDF.js worker locally (`import.meta.url`, no CDN), set `isEvalSupported: false`, and open external links with `target="_blank" rel="noopener noreferrer"`. For DOCX output, allowlist only safe HTML/CSS tags and URI schemes (`http:`, `https:`, `mailto:`, and `data:image/(png|jpeg|webp)` only for embedded diagrams); forbid `<script>`, `<style>`, `<iframe>`, `<object>`, `<embed>`, `<form>`, `data:image/svg+xml`, and all other `data:`/`javascript:` URIs; force `target="_blank" rel="noopener noreferrer"` on all `<a>` tags. Keep the stored object's default `ContentDisposition: attachment`, override `inline` only on `preview-url`, and emit `X-Content-Type-Options: nosniff` on `LocalStorage`'s `GET /api/files/:key` (and document the B2/S3 `nosniff` expectation).

## Consequences

- Course Materials are limited to three document formats with predictable 50 MB limits, and spoofed extensions/magic bytes are rejected with pending objects cleaned up.
- Legacy v1 image Course Materials are intentionally removed rather than migrated, since images belong to Q&A Attachments in v2.
- No conversion cost or third-party document leakage; `.pptx` stays download-only, and large `.docx` files require explicit user consent to preview.
- Untrusted PDF/DOCX rendering is constrained by local workers, sanitization, URI allowlists, and `nosniff`.
