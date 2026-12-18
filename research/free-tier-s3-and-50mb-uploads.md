# Free-Tier S3-Compatible Storage and 50 MB Upload Options

Research for [Issue #123](https://github.com/segni-gutema/gibiverse/issues/123) (`segni-gutema/gibiverse`).  
Scope: Evaluate free-tier S3-compatible object storage providers and Option A (API-proxied) vs. Option B (direct-to-S3 presigned URLs) for Gibiverse's `StorageProvider` contract and up-to-50 MB `Course Material` upload/preview/download lifecycle.

---

## Executive Summary

- **Recommended object storage provider:** **Cloudflare R2** (always-free **10 GB-month**, **1M Class A** ops/month, **10M Class B** ops/month, **$0 egress**, full `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` compatibility), with **Backblaze B2** (**10 GB** free, **no credit card required**, free egress up to 3x monthly storage or via Cloudflare CDN) or **Tigris** (**5 GB** free, **$0 egress**, **no credit card required**) as no-card alternatives.
- **Avoid for primary 50 MB storage:** **Supabase Storage** Free plan (only **1 GB** total storage, **50 MB** hard max file size with zero headroom, **7-day inactivity auto-pause**) and **AWS S3** Free Tier (time-limited **6 months / $200 credits** or legacy **12 months / 5 GB** with **$0.09/GB** egress afterward).
- **Recommended upload & delivery pattern:** **Option B (Direct-to-S3 Presigned PUT/GET URLs + Confirm Step)**. Option A (API-proxied) currently buffers up to 50 MB into Node memory via `Buffer.from(await file.arrayBuffer())` in `apps/api/src/routes/course-materials.ts`, hits a **4.5 MB** hard request body limit if `apps/web` runs on Vercel Functions, risks **30 s** Next.js `rewrites()` timeouts (`proxyTimeout`), risks OOM crashes on 512 MB free-tier API containers under concurrent uploads, doubles bandwidth/egress, and lacks HTTP `Range` (`206 Partial Content`) support for `pdfjs-dist` PDF previews.

---

## 1. Current Gibiverse Baseline

Grounded in the repository at commit `cbb960f`:

| Component | Current Behavior | Impact on S3 & 50 MB Uploads |
| --- | --- | --- |
| `apps/api/src/storage/types.ts` | `StorageProvider` defines `put(key, data, opts)`, `get(key)`, `delete(key)`, `exists(key)`, and `getUrl(key, opts?: { expiresIn?: number; disposition?: "inline" \| "attachment" })`. | Supports `getUrl()` for reads, but has no `getUploadUrl()` (presigned PUT) or `head()` method for verifying direct uploads. |
| `apps/api/src/storage/index.ts` | `createStorage()` throws if `STORAGE_PROVIDER === "s3"`. | S3 provider is explicitly stubbed as unimplemented in v1. |
| `apps/api/src/storage/local.ts` | `LocalStorage` writes to `STORAGE_LOCAL_PATH`, tracks `contentTypes` in an in-memory `Map`, and `getUrl()` returns `/api/files/${encodeURIComponent(key)}?disposition=${disposition}`. | `/api/files/:key` is not mounted in `apps/api/src/app.ts` yet; `courseMaterials.stream()` uses `row.mimeType` from Postgres and `storage.get(row.filePath)` instead. |
| `apps/api/src/routes/course-materials.ts` | `POST /api/course-materials` validates `form` via `zValidator`, buffers `Buffer.from(await file.arrayBuffer())` (line 110), and passes it to `courseMaterials.upload()`. `/preview` (`inline`) and `/download` (`attachment`) call `courseMaterials.stream(id)`. | Holding full 50 MB files in `Buffer` plus `FormData` parsing spikes memory to ~100–150 MB per concurrent upload; streaming routes lack `Range` support. |
| `apps/api/src/modules/course-materials/index.ts` | Validates Course existence and file constraints, writes `course-materials/${id}/${safeName}`, inserts `course_material` row, and deletes the stored object if DB insert fails. | Atomic rollback on DB error already exists for Option A; Option B needs a confirm step plus orphan cleanup. |
| `apps/web/next.config.ts` & `apps/web/proxy.ts` | `next.config.ts` rewrites `/api/:path*` to `${API_URL}/api/:path*`. `proxy.ts` excludes `/api/*` via its `matcher`. | `proxy.ts` does not buffer `/api/*`, so `proxyClientMaxBodySize` is bypassed on `rewrites()`, **but** Next.js `rewrites()` still enforces `experimental.proxyTimeout` (30 s default) and hosting platforms (e.g., Vercel) enforce body limits. |
| `apps/web/lib/upload-course-material.ts` | Sends `FormData` via `XMLHttpRequest` to `POST /api/course-materials` for `xhr.upload.onprogress`. | Directly adaptable to Option B by `PUT`ting the `File` via `XMLHttpRequest` to a presigned URL while keeping progress events intact. |
| `apps/web/components/course-material-preview/` | `pdf-preview.tsx` passes `/api/course-materials/:id/preview` to `react-pdf` (`pdfjs-dist`); `docx-preview.tsx` runs `fetch(fileUrl)` -> `mammoth.convertToHtml()`; `image-preview.tsx` renders `<img>`; `download-fallback.tsx` uses `<a href="/api/course-materials/:id/download" download={fileName}>`. | Under Option B, `pdf-preview.tsx` (`Range` requests) and `docx-preview.tsx` (`fetch`) hit the S3 bucket cross-origin, requiring explicit bucket CORS rules; cross-origin `<a download>` ignores `download` unless `Content-Disposition: attachment` is served. |
| `packages/shared/src/types/course-material.ts` & `packages/shared/src/validation/course-material.ts` | `MAX_FILE_SIZE_MB = 50` (`52,428,800` bytes). Allowed extensions: `.pdf`, `.docx`, `.pptx`, `.png`, `.jpg`, `.jpeg`, `.webp`. Allowed MIME types: PDF, DOCX, PPTX, PNG, JPEG, WebP. | Safe allowlist already excludes active browser-scriptable formats like `.html` and `.svg`. |

---

## 2. Free-Tier S3-Compatible Provider Comparison

All metrics below are verified against official provider documentation:

| Provider | Free Storage | Free Egress | Free Operations / Month | Free Tier Duration | Credit Card Required? | AWS SDK v3 (`@aws-sdk/client-s3` + `s3-request-presigner`) | Presigned `GetObject` `ResponseContentDisposition` | `createPresignedPost` (`content-length-range`) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Cloudflare R2** | **10 GB-month** (Standard) | **Unlimited ($0.00/GB)** | **1M Class A** (writes/lists), **10M Class B** (reads) | Always free | **Yes** (card, PayPal, Apple/Google Pay, or Stripe Link required to enable R2) | Full (`region: "auto"`, `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`) | Supported (`response-content-disposition`) | Not supported / use presigned `PUT` |
| **Backblaze B2** | **10 GB** | **3x avg monthly storage** (unlimited via Cloudflare/Bandwidth Alliance CDN; $0.01/GB overage) | **Unlimited Class A/B/C** (Class D notifications: 2,500/day free) | Always free | **No** (free tier works without card; billing needed for >10 GB / overages) | Full (`https://s3.<region>.backblazeb2.com`, SigV4) | Supported (`ResponseContentDisposition`) | **Not supported** (must use presigned `PUT`) |
| **Tigris** | **5 GB** (Standard) | **Unlimited ($0.00/GB)** | **10,000 PUT/COPY/POST/LIST**, **100,000 GET** | Always free | **No** | Full (S3-compatible endpoint, SigV4) | Standard S3 presigned `GetObject` | Standard S3 API |
| **Supabase Storage (S3)** | **1 GB** | **10 GB** (5 GB cached + 5 GB uncached) | Plan quota-bound (no per-op pricing) | Always free (pauses after **7 days** of inactivity) | **No** | Partial (`https://<ref>.storage.supabase.co/storage/v1/s3`, SigV4; toggle in Dashboard) | Supported via S3 query override / native `download` param | Not standard S3 (`PutBucketCors`/ACLs coupled to RLS) |
| **AWS S3 Free Tier** | **5 GB** (legacy 12-mo) / **$200 credits** (post-Jul 2025 Free Plan) | **100 GB/mo** (12-mo across AWS; then **$0.09/GB**) | **2,000 PUT/POST/LIST**, **20,000 GET** (legacy 12-mo) | **6 months** (Free Plan) or **12 months** (legacy) | **Yes** (mandatory at signup with temporary ~$1 hold) | Native AWS S3 | Native (`ResponseContentDisposition`) | Native (`createPresignedPost`) |

### Provider Notes & Official Sources

1. **Cloudflare R2**
   - **Pricing & Free Tier:** 10 GB-month Standard storage, 1 million Class A operations/month, 10 million Class B operations/month, and $0 egress. Paid overages are $0.015/GB-month ($0.0185/GB-month starting Jan 1 / Mar 15, 2027), $4.50/million Class A, and $0.36/million Class B. Infrequent Access storage has no free tier. ([Cloudflare R2 Pricing](https://developers.cloudflare.com/r2/pricing/))
   - **Payment Requirement:** R2 requires adding a valid payment method (credit/debit card, PayPal, Apple Pay, Google Pay, or Stripe Link) before provisioning buckets, even if monthly usage stays within the free tier. ([Cloudflare R2 Pricing](https://developers.cloudflare.com/r2/pricing/))
   - **S3 Compatibility & Presigning:** Works directly with `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` (`region: "auto"`). Presigned URLs support `PutObject` and `GetObject` (expirations from 1 second to 7 days) and `response-content-disposition` / `response-content-type` query overrides. Bucket CORS rules are configured via Dashboard, Wrangler, or Cloudflare API (`AllowedOrigins`, `AllowedMethods`, `AllowedHeaders`, `ExposeHeaders`, `MaxAgeSeconds`). ([Cloudflare R2 Presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/), [Cloudflare R2 S3 API Compatibility](https://developers.cloudflare.com/r2/api/s3/api/), [Cloudflare R2 CORS](https://developers.cloudflare.com/r2/buckets/cors/))

2. **Backblaze B2**
   - **Pricing & Free Tier:** First 10 GB of storage is always free, and signup does not require a credit card. Standard API calls (Classes A, B, and C, including S3 `PutObject`/`GetObject`/list) are free; Class D event notifications include 2,500 calls/day free. Paid storage above 10 GB is $6.95/TB-month (~$0.00695/GB-month). ([Backblaze B2 Pricing](https://www.backblaze.com/cloud-storage/pricing))
   - **Egress Caveat:** Free egress equals up to **3x average monthly stored volume** (with $0.01/GB above that, and legacy unbilled free accounts historically capped at 1 GB/day). If Gibiverse only stores 1 GB early on, 3x egress is only **3 GB/month**—unless egress is routed through a Bandwidth Alliance CDN partner such as Cloudflare, which is free. ([Backblaze B2 Pricing](https://www.backblaze.com/cloud-storage/pricing))
   - **S3 Compatibility & CORS:** Supports SigV4 presigned `PutObject` / `GetObject` URLs and `ResponseContentDisposition` overrides, plus bucket CORS rules (`s3_put`, `s3_get`, `s3_head`, etc., `MaxAgeSeconds` 0–86400). **Does not support `createPresignedPost`**; browser uploads must use presigned `PUT`. ([Backblaze S3-Compatible API](https://www.backblaze.com/docs/cloud-storage-s3-compatible-api), [Backblaze CORS Rules](https://www.backblaze.com/docs/cloud-storage-cross-origin-resource-sharing-cors-rules))

3. **Tigris**
   - **Pricing & Free Tier:** Always-free tier includes 5 GB storage, 10,000 PUT/COPY/POST/LIST requests/month, 100,000 GET requests/month, $0 egress, and **no credit card required**. Useful if zero-card + zero-egress are both hard requirements, though its 5 GB / 10k PUT ceiling is much smaller than R2's 10 GB / 1M Class A. ([Tigris Pricing](https://www.tigrisdata.com/pricing/))

4. **Supabase Storage (S3 Compatibility)**
   - **Free Plan Limits:** Only **1 GB** storage, **10 GB** total egress (5 GB cached + 5 GB uncached), **50 MB** maximum individual upload size, hard restrictions on overages, and automatic pausing after **7 days** of project inactivity. Twenty 50 MB `Course Material` files would exhaust the entire 1 GB quota, and 50 MB leaves zero headroom above Gibiverse's `MAX_FILE_SIZE_MB = 50`. ([Supabase Storage Limits](https://supabase.com/docs/guides/storage/limits))
   - **S3 Compatibility:** Requires enabling S3 access in Dashboard Storage Settings (`https://<project-ref>.storage.supabase.co/storage/v1/s3`). Supports `PutObject`, `GetObject`, SigV4 presigned URLs, and `response-content-disposition`, but bucket access and CORS behavior are coupled to Postgres RLS and Supabase's Storage gateway rather than standard S3 bucket policies. ([Supabase S3 Compatibility](https://supabase.com/docs/guides/storage/s3/compatibility))

5. **AWS S3 Free Tier**
   - **Time-Limited & Card-Required:** AWS requires a valid credit/debit card at signup. Since July 2025, new AWS Free Account plans provide up to **$200 in credits** for **up to 6 months** (replacing the older 12-month 5 GB / 20,000 GET / 2,000 PUT / 100 GB egress trial). Once credits or 12 months end, standard `us-east-1` S3 pricing applies (~$0.023/GB-month storage and **$0.09/GB** internet egress after 100 GB/month), making it risky for a file-sharing app. ([AWS Free Tier](https://aws.amazon.com/free/), [Amazon S3 Pricing](https://aws.amazon.com/s3/pricing/))

---

## 3. Upload & Delivery Architecture: Option A vs. Option B

### Option A: API-Proxied Upload & Streaming (`apps/web` -> `apps/api` -> S3)

`POST /api/course-materials` receives `multipart/form-data` (either via `apps/web/next.config.ts` `/api/*` rewrite or direct to `apps/api`), validates inputs, uploads to S3 via `StorageProvider.put()`, and streams `/preview` and `/download` back through Hono.

**Critical bottlenecks for 50 MB files on free-tier infrastructure:**

1. **Vercel / Serverless Body Size Caps:** If `apps/web` is deployed on Vercel Hobby (or any route proxying through Vercel Functions), the hard request body limit is **4.5 MB** (`413 FUNCTION_PAYLOAD_TOO_LARGE`; max 20 MiB beta only when opting into Fluid Compute with 4 GB RAM). A 50 MB upload through Next.js `/api/*` on Vercel will always fail. ([Vercel Functions Limits](https://vercel.com/docs/functions/limitations#request-body-size))
2. **Next.js Rewrite Timeouts & Buffering:** In `apps/web/proxy.ts`, `/api/*` is excluded from `config.matcher`, avoiding Next.js `proxyClientMaxBodySize` (10 MB default when `proxy.ts` or `middleware.ts` reads/clones bodies). However, `next.config.ts` `rewrites()` still enforces `experimental.proxyTimeout` (**30,000 ms** default), which slow 50 MB student uploads can exceed unless explicitly raised. ([Next.js `proxyClientMaxBodySize`](https://nextjs.org/docs/app/api-reference/config/next-config-js/proxyClientMaxBodySize), [Next.js `rewrites`](https://nextjs.org/docs/app/api-reference/config/next-config-js/rewrites))
3. **Free-Tier Compute Memory (512 MB RAM):** On free container hosts such as Render Free Web Services (**512 MB RAM**, **0.1 CPU**), `apps/api/src/routes/course-materials.ts` currently runs `zValidator("form", ...)` followed by `Buffer.from(await file.arrayBuffer())`. That buffers the multipart payload and allocates a full 50 MB `Buffer` (~100–150 MB peak per request), so 2–3 concurrent uploads can OOM the API process. Switching to Hono `bodyLimit` + `file.stream()` + `@aws-sdk/lib-storage` (`Upload`) lowers peak RAM, but still consumes API CPU, sockets, and outbound bandwidth. ([Render Free Tier](https://render.com/docs/free), [Hono Body Limit Middleware](https://hono.dev/docs/middleware/builtin/body-limit))
4. **Double Egress & No PDF `Range` Requests:** Streaming `/preview` and `/download` through `apps/api` doubles network transfer (Storage -> API -> Browser) and returns a plain full-body `c.body(stream)` without HTTP `Range` (`206 Partial Content`) support, forcing `pdfjs-dist` (`react-pdf`) to download an entire 50 MB PDF before rendering page 1.

### Option B: Direct-to-S3 Presigned PUT/GET URLs + Confirm Step

1. **Upload Intent (`POST /api/course-materials/upload-intent`):** Authenticated `Student` submits metadata + file descriptor (`fileName`, `fileSize`, `mimeType`, `title`, `courseId`, `courseMaterialType`, `academicPeriod`). API validates against `@gibiverse/shared/validation` (`<= 50 MB`, allowed MIME/extension, valid `courseId`), generates `id` + `storageKey = course-materials/${id}/${safeName}`, and returns a short-lived presigned `PutObject` URL (`expiresIn: 300`, signed `Content-Type` and `Content-Length`).
2. **Direct Browser Upload (`XMLHttpRequest` `PUT`):** `apps/web/lib/upload-course-material.ts` sends the raw `File` directly to the presigned URL using `XMLHttpRequest` (`PUT`), preserving `xhr.upload.onprogress` while completely bypassing `apps/web` and `apps/api` payload/memory/timeout limits.
3. **Confirm & Verify (`POST /api/course-materials`):** Client calls `apps/api` with the reserved `id` / `storageKey` + metadata. `apps/api` performs `HeadObject` (via `StorageProvider.head(key)`) to verify the object exists, is non-empty, and `size <= MAX_FILE_SIZE_BYTES` before inserting the `course_material` row in PostgreSQL. If `HeadObject` shows an invalid size or DB insert fails, `apps/api` calls `storage.delete(key)`. A bucket lifecycle rule (e.g., 24-hour expiration on unconfirmed/temp uploads or prefix cleanup) handles abandoned client uploads.
4. **Preview & Download Delivery:** `StorageProvider.getUrl(key, { expiresIn: 300, disposition })` returns a short-lived presigned `GetObject` URL (served via `GET /api/course-materials/:id/preview` / `/download` redirect or JSON URL endpoint). The browser fetches bytes directly from S3/R2 with native HTTP `Range` support.

### Impact on `apps/web` Components & `LocalStorage` Parity

| Area | Impact under Option B | Required Change |
| --- | --- | --- |
| `apps/web/lib/upload-course-material.ts` | Currently posts `FormData` to `/api/course-materials` via `XMLHttpRequest`. | Split into 3 steps: JSON `POST` to upload-intent -> `XHR PUT` raw `File` with exact signed `Content-Type` to `uploadUrl` (keeping `xhr.upload.onprogress`) -> JSON `POST` confirm. |
| `apps/web/components/course-material-preview/pdf-preview.tsx` | `react-pdf` (`pdfjs-dist`) issues cross-origin `fetch`/XHR requests including HTTP `Range` headers for incremental page loading. | Bucket CORS must allow `GET`/`HEAD`, allow the `Range` request header, and expose `Accept-Ranges`, `Content-Length`, `Content-Range`, and `Content-Encoding` via `Access-Control-Expose-Headers`. |
| `apps/web/components/course-material-preview/docx-preview.tsx` | Calls `fetch(fileUrl)` client-side (`credentials: "same-origin"` by default) and reads `res.arrayBuffer()`. | Bucket CORS must allow `GET` from the web origin (`http://localhost:3000` in dev, production origin in prod). |
| `apps/web/components/course-material-preview/image-preview.tsx` | Renders `<img src={previewUrl} />`. | Works with presigned `GetObject` URLs without CORS (unless canvas pixels are read), as long as URL is short-lived and `Content-Type` matches image MIME. |
| `apps/web/components/course-material-preview/download-fallback.tsx` | Uses `<a href={courseMaterialDownloadUrl(id)} download={fileName}>`. | Browsers ignore `<a download>` on cross-origin URLs; presigned download URL **must** set `ResponseContentDisposition: 'attachment; filename="..."'`. |
| `apps/api/src/storage/local.ts` (`dev` & Playwright E2E) | Tests and local dev use `STORAGE_PROVIDER=local` without S3/MinIO. | Add `getUploadUrl()` and `head()` to `StorageProvider`. Implement `LocalStorage.getUploadUrl()` pointing to a local dev/test `PUT /api/files/:key` upload route and mount `GET /api/files/:key` (already referenced by `LocalStorage.getUrl()` and `apps/api/test/unit/storage.test.ts`), reading `Content-Disposition` from `?disposition=`. This keeps Option B's 3-step flow identical across `local` and `s3` without needing MinIO in CI. |

---

## 4. Security, CORS, and Header Behavior

1. **Private Buckets Only:** Keep the S3/R2 bucket private (block public bucket access). Never store public object URLs; issue short-lived SigV4 presigned `GetObject` URLs (e.g., 60–300 s) only after `apps/api` verifies the `course_material` record exists.
2. **Upload Size Enforcement Caveat:** Standard presigned `PutObject` URLs on Cloudflare R2 and Backblaze B2 **do not enforce a `content-length-range` condition** (`createPresignedPost` is unsupported on B2 and not used on R2). Mitigation:
   - Require the client to declare `fileSize` in upload-intent, validate `1 <= fileSize <= 52,428,800` in Zod, and sign `ContentLength: fileSize` into `PutObjectCommand` so S3/R2 rejects mismatched `Content-Length` headers (`SignatureDoesNotMatch`).
   - Verify actual stored object size via `HeadObject` during the confirm step before inserting into PostgreSQL, deleting any object exceeding `MAX_FILE_SIZE_BYTES`.
   - Configure a bucket lifecycle expiration rule (e.g., 1 day) for orphaned objects if a client crashes before confirm (e.g., uploading initially to `pending/${id}/${safeName}` or tagging/cleaning unconfirmed keys).
3. **`Content-Type` & `Content-Disposition` (`inline` vs. `attachment`):**
   - Pin `ContentType` on `PutObjectCommand` to the allowlisted MIME type from `ALLOWED_MIME_TYPES` (`packages/shared/src/types/course-material.ts`). Because `.html` and `.svg` are already disallowed, stored files cannot execute inline scripts under the bucket origin.
   - Set `ContentDisposition: attachment; filename="..."` as the default stored metadata on `PutObject` (safe fallback), and override via `ResponseContentDisposition` on `GetObject` presigned URLs (`inline; filename="..."` for `/preview`, `attachment; filename="..."` for `/download`). Escape quotes/backslashes in filenames (matching `contentDisposition()` in `apps/api/src/routes/course-materials.ts`).
   - Note on `302` redirects vs. JSON URL endpoint: `GET /api/course-materials/:id/download` works cleanly as a `302` redirect to a presigned `GetObject` URL with `ResponseContentDisposition: attachment`. For `docx-preview.tsx` (`fetch`) and `pdf-preview.tsx` (`pdfjs-dist`), returning the presigned URL in JSON (e.g., `GET /api/course-materials/:id/preview-url` or including it in `GET /api/course-materials/:id`) avoids cross-origin redirect preflight quirks with `Range` headers while keeping `LocalStorage` returning `/api/files/...`.
4. **Minimum Bucket CORS Policy (for Option B):**

```json
[
  {
    "AllowedOrigins": ["http://localhost:3000", "https://<production-web-origin>"],
    "AllowedMethods": ["GET", "HEAD", "PUT"],
    "AllowedHeaders": ["Content-Type", "Range"],
    "ExposeHeaders": [
      "ETag",
      "Accept-Ranges",
      "Content-Length",
      "Content-Range",
      "Content-Encoding"
    ],
    "MaxAgeSeconds": 3600
  }
]
```

([Cloudflare R2 CORS](https://developers.cloudflare.com/r2/buckets/cors/), [Backblaze CORS Rules](https://www.backblaze.com/docs/cloud-storage-cross-origin-resource-sharing-cors-rules))

---

## 5. Concrete Recommendation for Gibiverse

1. **Adopt Cloudflare R2** as the primary S3-compatible provider (`STORAGE_PROVIDER=s3`) using `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`, configured via `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and `S3_REGION` (`"auto"`). Use **Backblaze B2** (ideally fronted by Cloudflare CDN) or **Tigris** only if avoiding a payment method on file is a hard blocker.
2. **Adopt Option B (Presigned PUT/GET + Confirm)** as the upload/delivery architecture for S3, while extending `StorageProvider` (`getUploadUrl`, `head`) and mounting `/api/files/:key` for `LocalStorage` so local dev, Vitest, and Playwright E2E share the exact same 3-step client flow with zero external S3 dependency.
3. **If a temporary Option A stopgap is ever needed before Option B lands:** add Hono `bodyLimit({ maxSize: MAX_FILE_SIZE_BYTES })` and stream `file.stream()` instead of `Buffer.from(await file.arrayBuffer())`, **only** when `apps/api` is called directly (not behind Vercel's 4.5 MB limit) and traffic is low.
